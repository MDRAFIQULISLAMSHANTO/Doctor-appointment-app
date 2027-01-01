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
    session: a.session ?? 1,
    emergency: a.emergency === true,
    called_at: a.called_at ?? null,
    paid_amount: a.paid_amount ?? null,
    paid_method: a.paid_method ?? null,
    cancel_reason: a.cancel_reason ?? null,
    cancelled_by: a.cancelled_by ?? null,
    needs_new_day: a.needs_new_day === true,
    walk_in: a.is_manual === true,
    video: a.visit_type === "online" && !!a.video_room,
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
    edited_at: r.edited_at ?? null,
    updated_at: r.updated_at ?? null,
  };
}

export const cleanPhone = (v: unknown) => (typeof v === "string" ? v.replace(/\D/g, "") : "");

/** "  Md.  Rahim " and "md. rahim" are the same name. */
export const sameName = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? "").trim().replace(/\s+/g, " ").toLowerCase() === (b ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Ways one Bangladeshi number may have been stored: 01712345678 / 8801712345678. */
export function phoneForms(phone: string) {
  const d = cleanPhone(phone);
  const out = new Set([d]);
  if (d.startsWith("880")) out.add("0" + d.slice(3));
  if (d.startsWith("0")) out.add("88" + d);
  return [...out];
}

/**
 * The patient with this phone AND name, linked to the doctor; created if new.
 * A phone can hold several family members, so a phone alone never picks a
 * person: a mother and her son on one number stay two patients. Used for
 * walk-ins ("someone new on this number") and older guest bookings.
 */
export async function ensurePatient(
  ctx: DoctorCtx,
  input: { phone: string; name: string; age?: number | null; gender?: string | null },
): Promise<Patient> {
  const { svc, doctor } = ctx;
  const phone = cleanPhone(input.phone);
  const name = input.name.trim().replace(/\s+/g, " ") || "Patient";
  const gender = input.gender && ["male", "female", "other"].includes(input.gender.toLowerCase()) ? input.gender.toLowerCase() : null;
  const own: Profile = { name, age: input.age ?? null, gender };

  // 1. Someone this clinic already knows on this number, by the name it knows
  //    them by. A person inside an online account counts only once the clinic
  //    has its own copy of them (a name staff wrote). A link that exists only
  //    because the account booked here proves nothing about who is at the desk;
  //    staff can still pick that person from the list themselves.
  const { data: known } = await svc
    .from("doctor_patients")
    .select(`${PROFILE_COLS}, patients!inner(${PATIENT_COLS})`)
    .eq("doctor_id", doctor.id)
    .in("patients.phone", phoneForms(phone))
    .limit(20);
  for (const r of (known ?? []) as Row[]) {
    const raw = Array.isArray(r.patients) ? r.patients[0] : r.patients;
    if ((raw?.user_id || raw?.managed_by) && !r.name) continue;
    const p = toPatient(raw, r);
    if (p && sameName(p.name, name)) return p;
  }

  // 2. The same person (same number and name) from another clinic: link them,
  //    keeping what this clinic typed as its copy. Records inside an online
  //    account are left out: nobody has proved that number is theirs, so
  //    matching it would hand this visit to whoever signed up with it. The
  //    patient adds the new record with the portal code on the prescription.
  const { data: family } = await svc.from("patients").select(PATIENT_COLS).in("phone", phoneForms(phone)).order("created_at").limit(20);
  let p: Row | undefined = ((family ?? []) as Row[]).find((x) => !x.user_id && !x.managed_by && sameName(x.name, name));

  // 3. Otherwise a new person on this number.
  if (!p) {
    const ins = await svc
      .from("patients")
      .insert({ phone, name, age: own.age, gender, has_portal_access: false, created_by_doctor_id: doctor.id })
      .select(PATIENT_COLS)
      .single();
    if (ins.error) throw new Error(ins.error.message);
    p = ins.data as Row;
  }

  const ins = await svc.from("doctor_patients").insert({ doctor_id: doctor.id, patient_id: p.id, ...own });
  if (ins.error) {
    // Already linked (a parallel save): use that copy.
    const again = await svc.from("doctor_patients").select(PROFILE_COLS).eq("doctor_id", doctor.id).eq("patient_id", p.id).maybeSingle();
    if (!again.data) throw new Error(ins.error.message);
    return toPatient(p, again.data)!;
  }
  return toPatient(p, own)!;
}

/**
 * Someone who came without a phone. Always a new person: with no number there
 * is nothing to match them by, and two people can share a name.
 */
export async function noPhonePatient(ctx: DoctorCtx, input: { name: string; age?: number | null; gender?: string | null }): Promise<Patient> {
  const gender = input.gender && ["male", "female", "other"].includes(input.gender.toLowerCase()) ? input.gender.toLowerCase() : null;
  const own = { name: input.name.trim().replace(/\s+/g, " ") || "Patient", age: input.age ?? null, gender };
  const { data: p, error } = await ctx.svc.from("patients").insert({ phone: "", ...own, has_portal_access: false, created_by_doctor_id: ctx.doctor.id }).select(PATIENT_COLS).single();
  if (error) throw new Error(error.message);
  const link = await ctx.svc.from("doctor_patients").insert({ doctor_id: ctx.doctor.id, patient_id: p.id, ...own });
  if (link.error) throw new Error(link.error.message);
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
    svc.rpc("norm_name", { n: "x" }), // family support (several patients per phone)
  ]);
  schemaOk = checks.every((c) => !c.error);
  return schemaOk;
}
