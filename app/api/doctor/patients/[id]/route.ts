import { NextRequest, NextResponse } from "next/server";
import { bad, doctorHasPatient, getDoctor, toPatient, toRx, toVisit, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";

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

  return NextResponse.json({
    patient: toPatient(p),
    visits: (visits.data ?? []).map(toVisit),
    prescriptions: (rx.data ?? []).map(toRx),
    linked: true,
  });
}

// PATCH /api/doctor/patients/:id  body: { name?, age?, gender?, allergies?, blood_group? }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  if (!(await doctorHasPatient(ctx, id))) return bad("That patient wasn't found.", 404);
  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
  if (body.age === null || body.age === "") patch.age = null;
  else if (Number.isFinite(Number(body.age))) patch.age = Math.max(0, Math.min(130, Math.round(Number(body.age))));
  if (body.gender === null || ["male", "female", "other"].includes(body.gender)) patch.gender = body.gender;
  if (typeof body.allergies === "string") patch.allergies = body.allergies.trim() || null;
  if (typeof body.blood_group === "string") patch.blood_group = body.blood_group.trim() || null;
  if (Object.keys(patch).length === 0) return bad("Nothing to change.");
  const { data, error } = await ctx.svc.from("patients").update(patch).eq("id", id).select(PATIENT_COLS).single();
  if (error) return bad(error.message, 500);
  return NextResponse.json({ patient: toPatient(data) });
}
