// Server-only access for the doctor workspace. Every route resolves the doctor
// from the signed-in session and then reads with the service key, always
// filtered by that doctor's id. Nothing here trusts an id sent by the browser
// without checking it belongs to this doctor.
import "server-only";
import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { normaliseMedicines, type Patient, type Prescription, type Visit } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type DoctorRow = Row & { id: string; name: string; slug: string; specialty: string; currency?: string };

export async function getDoctor() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const svc = createServiceClient();
  const { data: doctor } = await svc.from("doctors").select("*").eq("user_id", user.id).maybeSingle();
  if (!doctor) return null;
  return { user, doctor: doctor as DoctorRow, svc };
}

export type DoctorCtx = NonNullable<Awaited<ReturnType<typeof getDoctor>>>;

export const unauthorised = () => NextResponse.json({ error: "Sign in as a doctor." }, { status: 401 });
export const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export const PATIENT_COLS = "*";

// ── Each clinic's own copy of a patient ─────────────────────────────────────
// A patient is one shared person (one phone, one Patient ID, one portal
// login). What a clinic records about them (name as written, age, sex,
// allergies, blood group) lives on that clinic's doctor_patients row. A clinic
// never sees or changes what another clinic or the patient wrote, so typing a
// phone number at the front desk reveals nothing about who else knows them.
// The shared record is shown only where the link says so (shares_profile):
// links from before migration 010, and patients who booked this doctor
// themselves. Anything else without a copy shows as "Patient", never the
// shared details.
export const PROFILE_COLS = "patient_id, name, age, gender, allergies, blood_group, shares_profile";
export type Profile = {
  name?: string | null;
  age?: number | null;
  gender?: string | null;
  allergies?: string | null;
  blood_group?: string | null;
  shares_profile?: boolean | null;
};

export function toPatient(p: Row | null | undefined, profile?: Profile | null): Patient | null {
  if (!p) return null;
  const own = profile?.name ? profile : null;
  const shared = !own && profile?.shares_profile === true;
  return {
    id: p.id,
    patient_code: p.patient_code ?? null,
    name: own ? own.name! : shared ? p.name : "Patient",
    phone: p.phone,
    age: own ? own.age ?? null : shared ? p.age ?? null : null,
    gender: own ? own.gender ?? null : shared ? p.gender ?? null : null,
    allergies: profile?.allergies ?? null,
    blood_group: profile?.blood_group ?? null,
  };
}

/** This clinic's copies for these patients, by patient id. */
export async function profilesFor(ctx: DoctorCtx, ids: (string | null | undefined)[]) {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  const map = new Map<string, Profile>();
  // In batches, so a long list never outgrows the request URL.
  const batches: string[][] = [];
  for (let i = 0; i < uniq.length; i += 100) batches.push(uniq.slice(i, i + 100));
  const results = await Promise.all(
    batches.map((ids) => ctx.svc.from("doctor_patients").select(PROFILE_COLS).eq("doctor_id", ctx.doctor.id).in("patient_id", ids)),
  );
  for (const { data } of results) for (const r of (data ?? []) as (Profile & { patient_id: string })[]) map.set(r.patient_id, r);
  return map;
}

/**
 * This clinic's patients matching what was typed: Patient ID (or a scanned
 * barcode), phone, or the name as this clinic knows it. No query → the most
 * recent links. Never returns anyone outside this clinic.
 */
export async function linkedPatients(ctx: DoctorCtx, raw: string, limit: number) {
  const base = () =>
    ctx.svc.from("doctor_patients").select(`first_visit, ${PROFILE_COLS}, patients!inner(${PATIENT_COLS})`).eq("doctor_id", ctx.doctor.id);
  const q = raw.trim();
  let queries;
  if (q.length < 2) {
    queries = [base().order("first_visit", { ascending: false }).limit(limit)];
  } else {
    const safe = q.replace(/[%,()*\\]/g, " ").trim();
    const digits = q.replace(/\D/g, "");
    const idOrPhone = [`patient_code.ilike.%${safe}%`];
    if (digits.length >= 4) idOrPhone.push(`phone.ilike.%${digits}%`);
    queries = [
      base().or(idOrPhone.join(","), { referencedTable: "patients" }).limit(limit),
      base().ilike("name", `%${safe}%`).limit(limit),
      // Links that share the patient's own profile: match the shared name.
      base().is("name", null).eq("shares_profile", true).ilike("patients.name", `%${safe}%`).limit(limit),
    ];
  }
  const found = new Map<string, { patient: Patient; first_visit: string | null }>();
  for (const { data } of await Promise.all(queries)) {
    for (const r of (data ?? []) as Row[]) {
      const p = toPatient(Array.isArray(r.patients) ? r.patients[0] : r.patients, r);
      if (p && !found.has(p.id)) found.set(p.id, { patient: p, first_visit: r.first_visit ?? null });
    }
  }
  return [...found.values()];
}

/** Visits with each patient shown as this clinic knows them. */
export async function toVisits(ctx: DoctorCtx, rows: Row[]): Promise<Visit[]> {
  const profiles = await profilesFor(ctx, rows.map((r) => r.patient_id));
  return rows.map((r) => toVisit(r, profiles.get(r.patient_id)));
}

export function toVisit(a: Row, profile?: Profile | null): Visit {
  const p = Array.isArray(a.patients) ? a.patients[0] : a.patients;
  const patient =
    toPatient(p, profile) ??
    (a.guest_name || a.guest_phone
      ? { id: "", patient_code: null, name: a.guest_name || "Patient", phone: a.guest_phone || "", age: a.guest_age ?? null, gender: a.guest_gender ?? null }
      : null);
  return {
    id: a.id,
    date: a.date,
    time_slot: a.time_slot,
    serial_number: a.serial_number ?? null,
    status: a.status,
    service: a.service,
    visit_type: a.visit_type,
    fee: a.fee ?? null,
    problem_text: a.problem_text ?? null,
    notes: a.notes ?? null,
    created_at: a.created_at,
    checked_in_at: a.checked_in_at ?? null,
    completed_at: a.completed_at ?? null,
    patient,
  };
}

export function toRx(r: Row): Prescription {
  return {
    id: r.id,
    appointment_id: r.appointment_id,
    patient_id: r.patient_id ?? null,
    complaints: r.complaints ?? null,
    diagnosis: r.diagnosis ?? null,
    investigations: r.investigations ?? null,
    advice: r.advice ?? null,
    medicines: normaliseMedicines(r.medicines?.length ? r.medicines : r.medications),
    notes: r.notes ?? r.rx_notes ?? null,
    fee: r.fee ?? r.bill_amount ?? null,
    next_appointment_date: r.next_appointment_date ?? null,
    vitals: r.vitals ?? null,
    created_at: r.created_at,
  };
}

export const cleanPhone = (v: unknown) => (typeof v === "string" ? v.replace(/\D/g, "") : "");

/**
 * The patient for this phone, created if new, and linked to the doctor.
 * Used for walk-ins and for older guest bookings that had no patient record.
 */
export async function ensurePatient(
  ctx: DoctorCtx,
  input: { phone: string; name: string; age?: number | null; gender?: string | null },
): Promise<Patient> {
  const { svc, doctor } = ctx;
  const phone = cleanPhone(input.phone);
  const gender = input.gender && ["male", "female", "other"].includes(input.gender.toLowerCase()) ? input.gender.toLowerCase() : null;
  let { data: p } = await svc.from("patients").select(PATIENT_COLS).eq("phone", phone).maybeSingle();
  if (!p) {
    const ins = await svc
      .from("patients")
      .insert({ phone, name: input.name.trim() || "Patient", age: input.age ?? null, gender, has_portal_access: false, created_by_doctor_id: doctor.id })
      .select(PATIENT_COLS)
      .single();
    if (ins.error) {
      // Lost a race with another insert for the same phone: read it back.
      const again = await svc.from("patients").select(PATIENT_COLS).eq("phone", phone).maybeSingle();
      if (!again.data) throw new Error(ins.error.message);
      p = again.data;
    } else {
      p = ins.data;
    }
  }
  const { data: link } = await svc.from("doctor_patients").select(PROFILE_COLS).eq("doctor_id", doctor.id).eq("patient_id", p!.id).maybeSingle();
  if (link) return toPatient(p, link)!;

  // First visit to this clinic: the clinic's copy is what the front desk typed,
  // never the details another clinic or the patient entered.
  const own: Profile = { name: input.name.trim() || "Patient", age: input.age ?? null, gender };
  const ins = await svc.from("doctor_patients").insert({ doctor_id: doctor.id, patient_id: p!.id, ...own });
  if (ins.error) {
    // Lost a race with another save for the same person: use that copy.
    const again = await svc.from("doctor_patients").select(PROFILE_COLS).eq("doctor_id", doctor.id).eq("patient_id", p!.id).maybeSingle();
    if (!again.data) throw new Error(ins.error.message);
    return toPatient(p, again.data)!;
  }
  return toPatient(p, own)!;
}

/** True when this doctor has seen (or booked) this patient. */
export async function doctorHasPatient(ctx: DoctorCtx, patientId: string) {
  const { data } = await ctx.svc.from("doctor_patients").select("patient_id").eq("doctor_id", ctx.doctor.id).eq("patient_id", patientId).maybeSingle();
  if (data) return true;
  const { count } = await ctx.svc.from("appointments").select("id", { count: "exact", head: true }).eq("doctor_id", ctx.doctor.id).eq("patient_id", patientId);
  return (count ?? 0) > 0;
}

// ── Database readiness ──────────────────────────────────────────────────────
// The workspace needs migration 010 (Patient ID, new prescription fields).
// Until it has been run, doctors keep the classic dashboard; once it has, the
// new workspace switches on by itself. A positive answer is remembered.
let schemaOk = false;
let lastCheck = 0;
export async function schemaReady(svc: DoctorCtx["svc"]) {
  if (schemaOk) return true;
  if (Date.now() - lastCheck < 15_000) return false;
  lastCheck = Date.now();
  const checks = await Promise.all([
    svc.from("patients").select("patient_code").limit(1),
    svc.from("prescriptions").select("vitals, complaints").limit(1),
    svc.from("doctor_patients").select("name, allergies, blood_group, shares_profile").limit(1),
  ]);
  schemaOk = checks.every((c) => !c.error);
  return schemaOk;
}
