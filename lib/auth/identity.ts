// Server-only helpers for the single sign-in used by doctors and patients.
// Doctors sign in with their email; patients were created with a phone-based
// placeholder email (<digits>@patient.docapp.local) until they add a real one.
// Either kind can type an email or a phone number on the same form.
import "server-only";
import { createServiceClient } from "@/lib/supabase/server";

export type Role = "super_admin" | "doctor" | "staff" | "patient";

export const PLACEHOLDER_DOMAIN = "@patient.docapp.local";
/** Assistants who made a password from a doctor's invite link. */
export const STAFF_DOMAIN = "@staff.docapp.local";
/** Made-up sign-in addresses: no one can receive mail at them, and no one may claim them. */
const SYNTHETIC_DOMAINS = [PLACEHOLDER_DOMAIN, STAFF_DOMAIN];

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isPlaceholderEmail(email: string | null | undefined) {
  const e = email?.trim().toLowerCase();
  return !!e && SYNTHETIC_DOMAINS.some((d) => e.endsWith(d));
}

/** The ways one Bangladeshi number can be stored: 01712345678, 8801712345678. */
export function phoneVariants(value: string): string[] {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 6) return [];
  const out = new Set<string>([digits]);
  if (digits.startsWith("880")) out.add("0" + digits.slice(3));
  if (digits.startsWith("0")) out.add("88" + digits);
  return [...out];
}

/**
 * Every auth email an identifier could belong to, most likely first.
 * Never returns more than a handful, so a sign-in tries at most a few accounts.
 */
export async function candidateEmails(identifier: string): Promise<string[]> {
  const raw = identifier.trim();
  if (!raw) return [];
  if (isEmail(raw)) return [raw.toLowerCase()];

  const variants = phoneVariants(raw);
  if (variants.length === 0) return [];
  const svc = createServiceClient();
  const out: string[] = [];

  // Patients: the auth email may have changed from the placeholder to a real one.
  const { data: patients } = await svc.from("patients").select("user_id").in("phone", variants).not("user_id", "is", null).limit(3);
  for (const p of (patients ?? []) as { user_id: string }[]) {
    const { data } = await svc.auth.admin.getUserById(p.user_id);
    if (data?.user?.email) out.push(data.user.email.toLowerCase());
  }
  // Placeholder emails for patients whose profile row is missing or stored differently.
  for (const v of variants) out.push(`${v}${PLACEHOLDER_DOMAIN}`);

  // Assistants who made a password from a doctor's invite link (only when a
  // doctor has actually added this number as an assistant).
  const local = variants.find((v) => v.startsWith("01"));
  if (local) {
    const { data: staff } = await svc.from("clinic_staff").select("id").eq("phone", local).not("user_id", "is", null).limit(1);
    if (staff?.length) out.push(`${local}${STAFF_DOMAIN}`);
  }

  // Doctors who saved this phone on their profile.
  const { data: doctors } = await svc.from("doctors").select("email").in("phone", variants).limit(2);
  for (const d of (doctors ?? []) as { email: string }[]) if (d.email) out.push(d.email.toLowerCase());

  return [...new Set(out)].slice(0, 6);
}

/**
 * The one patient account this number opens, if it has no email to send a
 * code to. Never a doctor's or an assistant's sign-in.
 */
export async function phoneOnlyPatient(identifier: string): Promise<{ userId: string; email: string; phone: string } | null> {
  if (isEmail(identifier)) return null;
  const phone = phoneVariants(identifier).find((v) => /^01[3-9]\d{8}$/.test(v));
  if (!phone) return null;
  const svc = createServiceClient();
  const { data } = await svc.from("patients").select("user_id").in("phone", phoneVariants(phone)).not("user_id", "is", null).limit(2);
  if (data?.length !== 1) return null;
  const { data: auth } = await svc.auth.admin.getUserById(data[0].user_id as string);
  const email = auth?.user?.email?.toLowerCase() ?? "";
  // One sign-in can be both: a doctor or assistant resets another way.
  if (!email.endsWith(PLACEHOLDER_DOMAIN) || (await roleOf(auth!.user!.id, email)) !== "patient") return null;
  const [doctor, staff] = await Promise.all([
    svc.from("doctors").select("id").eq("user_id", auth!.user!.id).limit(1),
    svc.from("clinic_staff").select("id").eq("user_id", auth!.user!.id).eq("status", "active").limit(1),
  ]);
  if (doctor.error || doctor.data?.length || staff.error || staff.data?.length) return null;
  return auth?.user ? { userId: auth.user.id, email, phone } : null;
}

/** What this signed-in user is, decided on the server. */
export async function roleOf(userId: string, email: string | null | undefined): Promise<Role | null> {
  if (email && process.env.SUPER_ADMIN_EMAIL && email.toLowerCase() === process.env.SUPER_ADMIN_EMAIL.toLowerCase()) return "super_admin";
  const svc = createServiceClient();
  const { data: doctor } = await svc.from("doctors").select("id").eq("user_id", userId).maybeSingle();
  if (doctor) return "doctor";
  const { data: staff } = await svc.from("clinic_staff").select("id").eq("user_id", userId).eq("status", "active").limit(1);
  if (staff?.length) return "staff";
  const { data: patient } = await svc.from("patients").select("id").eq("user_id", userId).maybeSingle();
  if (patient) return "patient";
  return null;
}

export const HOME: Record<Role, string> = {
  super_admin: "/super-admin",
  doctor: "/doctor",
  staff: "/desk",
  patient: "/patient",
};

/** Only same-site paths are allowed as a return address after sign-in. */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || next.length > 512) return null;
  // Browsers drop tabs/newlines and treat a backslash like "/", which can turn a
  // path into "//other-site". Refuse those, then keep only a same-site path.
  if (/[\u0000-\u001f\u007f\\]/.test(next) || !next.startsWith("/") || next.startsWith("//")) return null;
  let url: URL;
  try {
    url = new URL(next, "https://same.origin");
  } catch {
    return null;
  }
  if (url.origin !== "https://same.origin") return null;
  const path = url.pathname + url.search + url.hash;
  if (path.startsWith("/login") || path.startsWith("/forgot-password")) return null;
  return path;
}

/** Where to send a user after sign-in: their `next` if it fits their role, else home. */
export function landingFor(role: Role, next: string | null): string {
  if (!next) return HOME[role];
  const doctorArea = next.startsWith("/doctor") || next.startsWith("/admin");
  const adminArea = next.startsWith("/super-admin");
  if (role === "patient" && (doctorArea || adminArea)) return HOME[role];
  if (role === "doctor" && (adminArea || next.startsWith("/patient"))) return HOME[role];
  if (role === "staff" && (doctorArea || adminArea)) return HOME[role];
  return next;
}

/** "sh****@gmail.com" — enough for a person to recognise their own address. */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  const shown = user.slice(0, Math.min(2, user.length));
  return `${shown}${"•".repeat(Math.max(2, user.length - shown.length))}@${domain}`;
}
