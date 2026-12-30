// The doctor's assistant (front desk). A doctor invites someone by name and
// phone; the invite is a one-time link whose token is stored only as a hash.
// Whoever opens it signs in (or makes a password) and gets /desk for that
// doctor: today's list, check-in, payments and walk-ins. No medical records.
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import type { DoctorCtx } from "@/lib/doctor/server";
import { STAFF_DOMAIN } from "@/lib/auth/identity";
export const INVITE_DAYS = 7;
export const MAX_STAFF = 3;

export const staffEmail = (phone: string) => `${phone}${STAFF_DOMAIN}`;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function newInvite() {
  const token = randomBytes(24).toString("base64url");
  return { token, token_hash: hashToken(token), token_expires: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString() };
}

/** 01XXXXXXXXX, or "" if it isn't a Bangladeshi mobile number. */
export function bdMobile(v: unknown) {
  const d = String(v ?? "").replace(/\D/g, "").replace(/^880/, "0").replace(/^88(?=01)/, "").replace(/^(?=1\d{9}$)/, "0");
  return /^01[3-9]\d{8}$/.test(d) ? d : "";
}

export type StaffRow = { id: string; doctor_id: string; user_id: string | null; name: string; phone: string; status: "invited" | "active" | "removed" };

/** The signed-in assistant and the doctor whose desk they run, or null. */
export async function getStaff() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const svc = createServiceClient();
  const { data: staff } = await svc.from("clinic_staff").select("id, doctor_id, user_id, name, phone, status, last_seen_at")
    .eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!staff) return null;
  const { data: doctor } = await svc.from("doctors").select("*").eq("id", staff.doctor_id).maybeSingle();
  if (!doctor || doctor.active === false) return null;
  // Seen-at, at most every 5 minutes.
  if (!staff.last_seen_at || Date.now() - new Date(staff.last_seen_at).getTime() > 300_000) {
    await svc.from("clinic_staff").update({ last_seen_at: new Date().toISOString() }).eq("id", staff.id);
  }
  return { user, staff: staff as StaffRow, doctor, svc, ctx: { user, doctor, svc } as DoctorCtx };
}
