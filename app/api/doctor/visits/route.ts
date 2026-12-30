import { NextRequest, NextResponse } from "next/server";
import { addWalkIn, bookFor } from "@/lib/booking/desk";
import { bad, getDoctor, toVisits, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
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
// body: { patient_id } or { name, phone, age, gender }, plus { problem?, emergency?, service_id? }
// A walk-in: creates (or reuses) the patient and puts them in today's queue as
// Waiting. With { date, time_slot, booking: true } it books that time instead
// (coming back, or someone who phoned).
export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  const actor = { ctx, name: ctx.doctor.name, isDoctor: true };
  const r = body.booking === true ? await bookFor(actor, body) : await addWalkIn(actor, body);
  if (!r.ok) return bad(r.error, r.status);
  const { data } = await ctx.svc.from("appointments").select(VISIT_COLS).eq("id", r.id!).single();
  if (!data) return bad("Saved, but it couldn't be opened. Refresh the page.", 500);
  return NextResponse.json({ visit: (await toVisits(ctx, [data]))[0], ...(r.existing ? { existing: true } : {}) }, { status: r.existing ? 200 : 201 });
}
