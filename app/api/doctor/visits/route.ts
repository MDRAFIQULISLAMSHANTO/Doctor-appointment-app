import { NextRequest, NextResponse } from "next/server";
import { bad, cleanPhone, doctorHasPatient, ensurePatient, getDoctor, profilesFor, toPatient, toVisits, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
import type { Visit } from "@/lib/doctor/types";

const VISIT_COLS = `*, patients(${PATIENT_COLS})`;
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

// GET /api/doctor/visits?date=YYYY-MM-DD   → that day's queue (the browser sends its local date)
// GET /api/doctor/visits?from=…&to=…       → a range, for the appointments list
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const sp = req.nextUrl.searchParams;
  const date = sp.get("date");
  const from = sp.get("from");
  const to = sp.get("to");

  let q = ctx.svc.from("appointments").select(VISIT_COLS).eq("doctor_id", ctx.doctor.id);
  if (isDate(date)) q = q.eq("date", date);
  else if (isDate(from) && isDate(to)) q = q.gte("date", from).lte("date", to);
  else return bad("Pick a date.");

  const { data, error } = await q.order("date").order("serial_number", { ascending: true, nullsFirst: false }).order("created_at").limit(500);
  if (error) return bad(error.message, 500);
  const visits: Visit[] = await toVisits(ctx, data ?? []);

  // Which of these already have a prescription (one cheap query).
  const ids = visits.map((v) => v.id);
  if (ids.length) {
    const { data: rx } = await ctx.svc.from("prescriptions").select("appointment_id").in("appointment_id", ids);
    const done = new Set((rx ?? []).map((r: { appointment_id: string }) => r.appointment_id));
    visits.forEach((v) => (v.has_rx = done.has(v.id)));
  }
  return NextResponse.json({ visits });
}

// POST /api/doctor/visits
// body: { patient_id } or { name, phone, age, gender }, plus { date, time_slot, problem? }
// A walk-in: creates (or reuses) the patient and puts them in today's queue as Waiting.
export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  const date = typeof body.date === "string" && isDate(body.date) ? body.date : null;
  const time = typeof body.time_slot === "string" && body.time_slot.trim() ? body.time_slot.trim() : null;
  if (!date || !time) return bad("Missing date or time.");

  let patient;
  if (typeof body.patient_id === "string" && body.patient_id) {
    // By id only for this doctor's own patients; a new patient comes by phone.
    if (!(await doctorHasPatient(ctx, body.patient_id))) return bad("That patient wasn't found.", 404);
    const { data } = await ctx.svc.from("patients").select(PATIENT_COLS).eq("id", body.patient_id).maybeSingle();
    if (!data) return bad("That patient wasn't found.", 404);
    // No link yet means an appointment the patient booked themselves: they shared their profile.
    await ctx.svc.from("doctor_patients").upsert({ doctor_id: ctx.doctor.id, patient_id: data.id, shares_profile: true }, { onConflict: "doctor_id,patient_id", ignoreDuplicates: true });
    patient = toPatient(data, (await profilesFor(ctx, [data.id])).get(data.id))!;
  } else {
    const phone = cleanPhone(body.phone);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (phone.length < 10) return bad("Enter the patient's phone number (at least 10 digits).");
    if (!name) return bad("Enter the patient's name.");
    const age = Number.isFinite(Number(body.age)) && body.age !== "" && body.age !== null ? Math.max(0, Math.min(130, Math.round(Number(body.age)))) : null;
    try {
      patient = await ensurePatient(ctx, { phone, name, age, gender: typeof body.gender === "string" ? body.gender : null });
    } catch (e) {
      return bad(e instanceof Error ? e.message : "Couldn't save the patient.", 500);
    }
  }

  // Already in today's queue? Open that visit instead of adding a second one.
  const { data: existing } = await ctx.svc
    .from("appointments")
    .select(VISIT_COLS)
    .eq("doctor_id", ctx.doctor.id)
    .eq("patient_id", patient.id)
    .eq("date", date)
    .not("status", "in", "(cancelled,no-show)")
    .limit(1)
    .maybeSingle();
  if (existing) return NextResponse.json({ visit: (await toVisits(ctx, [existing]))[0], existing: true });

  const { data: last } = await ctx.svc
    .from("appointments")
    .select("serial_number")
    .eq("doctor_id", ctx.doctor.id)
    .eq("date", date)
    .order("serial_number", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  const serial = (last?.serial_number ?? 0) + 1;

  const { data: created, error } = await ctx.svc
    .from("appointments")
    .insert({
      doctor_id: ctx.doctor.id,
      patient_id: patient.id,
      date,
      time_slot: time,
      service: ctx.doctor.specialty || "Consultation",
      visit_type: "in-person",
      status: "checked-in",
      checked_in_at: new Date().toISOString(),
      problem_text: typeof body.problem === "string" ? body.problem.trim() || null : null,
      serial_number: serial,
      is_manual: true,
      fee: 0,
    })
    .select(VISIT_COLS)
    .single();
  if (error) return bad(error.message, 500);
  return NextResponse.json({ visit: (await toVisits(ctx, [created]))[0] }, { status: 201 });
}
