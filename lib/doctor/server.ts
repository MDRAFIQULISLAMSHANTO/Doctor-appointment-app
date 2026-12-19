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

export function toPatient(p: Row | null | undefined): Patient | null {
  if (!p) return null;
  return {
    id: p.id,
    patient_code: p.patient_code ?? null,
    name: p.name,
    phone: p.phone,
    age: p.age ?? null,
    gender: p.gender ?? null,
    allergies: p.allergies ?? null,
    blood_group: p.blood_group ?? null,
  };
}

export function toVisit(a: Row): Visit {
  const p = Array.isArray(a.patients) ? a.patients[0] : a.patients;
  const patient =
    toPatient(p) ??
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
  let { data: p } = await svc.from("patients").select(PATIENT_COLS).eq("phone", phone).maybeSingle();
  if (!p) {
    const gender = input.gender && ["male", "female", "other"].includes(input.gender.toLowerCase()) ? input.gender.toLowerCase() : null;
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
  await svc.from("doctor_patients").upsert({ doctor_id: doctor.id, patient_id: p!.id }, { onConflict: "doctor_id,patient_id", ignoreDuplicates: true });
  return toPatient(p)!;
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
  const [a, b] = await Promise.all([
    svc.from("patients").select("patient_code").limit(1),
    svc.from("prescriptions").select("vitals, complaints").limit(1),
  ]);
  schemaOk = !a.error && !b.error;
  return schemaOk;
}
