import { NextRequest, NextResponse } from "next/server";
import { has014 } from "@/lib/schema";
import { bad, doctorHasPatient, getDoctor, profilesFor, toPatient, toRx, toVisit, unauthorised, PATIENT_COLS, PROFILE_COLS } from "@/lib/doctor/server";

// GET /api/doctor/patients/:id → the patient, their visits and prescriptions with this doctor.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;

  // Only this doctor's own patients (linked, or booked with them). Anyone else
  // looks the same as a missing record, so IDs can't be probed.
  if (!(await doctorHasPatient(ctx, id))) return bad("That patient wasn't found.", 404);
  const { data: p } = await ctx.svc.from("patients").select(PATIENT_COLS).eq("id", id).maybeSingle();
  if (!p) return bad("That patient wasn't found.", 404);

  const [visits, rx] = await Promise.all([
    ctx.svc.from("appointments").select(`*, patients(${PATIENT_COLS})`).eq("doctor_id", ctx.doctor.id).eq("patient_id", id).order("date", { ascending: false }).order("created_at", { ascending: false }).limit(100),
    ctx.svc.from("prescriptions").select("*").eq("doctor_id", ctx.doctor.id).eq("patient_id", id).order("created_at", { ascending: false }).limit(100),
  ]);

  // The doctor's own remarks, kept apart from the prescription (migration 013).
  const rxIds = ((rx.data ?? []) as { id: string }[]).map((r) => r.id);
  const { data: priv } = rxIds.length
    ? await ctx.svc.from("prescription_private").select("prescription_id, remarks").eq("doctor_id", ctx.doctor.id).in("prescription_id", rxIds)
    : { data: [] };
  const remarks = new Map(((priv ?? []) as { prescription_id: string; remarks: string | null }[]).map((r) => [r.prescription_id, r.remarks]));

  const profile = (await profilesFor(ctx, [id])).get(id);
  // What the patient wrote about their own health, only for a patient who was
  // signed in when they booked this doctor. shares_profile isn't enough: older
  // links the clinic made itself carry it too.
  const shares = (await has014(ctx.svc))
    && (await ctx.svc.from("doctor_patients").select("shares_health").eq("doctor_id", ctx.doctor.id).eq("patient_id", id).maybeSingle()).data?.shares_health === true;
  const told = shares
    ? (await ctx.svc.from("patient_health").select("allergies, conditions, no_conditions").eq("patient_id", id).maybeSingle()).data
    : null;
  // The portal code lets the patient add this record to their online account.
  // Only the clinic that created the record prints it, and only while nobody
  // has the record yet.
  const portal_code = p.created_by_doctor_id === ctx.doctor.id && !p.user_id && !p.managed_by ? (p.claim_code ?? null) : null;
  return NextResponse.json({
    patient: { ...toPatient(p, profile)!, told, portal_code },
    visits: (visits.data ?? []).map((v: Parameters<typeof toVisit>[0]) => toVisit(v, profile)),
    prescriptions: (rx.data ?? []).map((r: Parameters<typeof toRx>[0]) => ({ ...toRx(r), private_remarks: remarks.get(r.id) ?? null })),
    linked: true,
  });
}

// PATCH /api/doctor/patients/:id  body: { name?, age?, gender?, allergies?, blood_group? }
// Changes this clinic's copy only. The shared record (what the patient or other
// clinics see) is never changed here.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  if (!(await doctorHasPatient(ctx, id))) return bad("That patient wasn't found.", 404);
  const { data: p } = await ctx.svc.from("patients").select(PATIENT_COLS).eq("id", id).maybeSingle();
  if (!p) return bad("That patient wasn't found.", 404);
  const cur = toPatient(p, (await profilesFor(ctx, [id])).get(id))!;

  const body = await req.json().catch(() => ({}));
  const next = { name: cur.name, age: cur.age, gender: cur.gender, allergies: cur.allergies ?? null, blood_group: cur.blood_group ?? null };
  if (typeof body.name === "string" && body.name.trim()) next.name = body.name.trim().slice(0, 120);
  if (body.age === null || body.age === "") next.age = null;
  else if (body.age !== undefined && Number.isFinite(Number(body.age))) next.age = Math.max(0, Math.min(130, Math.round(Number(body.age))));
  if (body.gender === null || body.gender === "" || ["male", "female", "other"].includes(body.gender)) next.gender = body.gender || null;
  if (typeof body.allergies === "string") next.allergies = body.allergies.trim().slice(0, 500) || null;
  if (typeof body.blood_group === "string") next.blood_group = body.blood_group.trim().slice(0, 5) || null;

  // A name on the clinic's copy means staff wrote who this is (ensurePatient
  // relies on it), so noting an allergy never copies the shared name across.
  const who = next.name !== cur.name || next.age !== cur.age || next.gender !== cur.gender;
  const copy = who ? next : { allergies: next.allergies, blood_group: next.blood_group };
  const { data: saved, error } = await ctx.svc
    .from("doctor_patients")
    .upsert({ doctor_id: ctx.doctor.id, patient_id: id, ...copy }, { onConflict: "doctor_id,patient_id" })
    .select(PROFILE_COLS).single();
  if (error) return bad("Couldn't save. Try again.", 500);
  return NextResponse.json({ patient: toPatient(p, saved) });
}
