import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, toVisits, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
import { realId } from "@/lib/booking/desk";
import { changeVisit } from "@/lib/doctor/changeVisit";

// GET /api/doctor/visits/:id → one of this doctor's visits (for links from other pages).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  // A visit made offline keeps its temporary id in the address until it is opened again.
  const id = await realId(ctx.svc, ctx.doctor.id, (await params).id);
  if (!id) return bad("That visit wasn't found.", 404);
  const { data } = await ctx.svc.from("appointments").select(`*, patients(${PATIENT_COLS})`).eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!data) return bad("That visit wasn't found.", 404);
  const { count } = await ctx.svc.from("prescriptions").select("id", { count: "exact", head: true }).eq("appointment_id", id);
  return NextResponse.json({ visit: { ...(await toVisits(ctx, [data]))[0], has_rx: (count ?? 0) > 0 } });
}

// PATCH /api/doctor/visits/:id  body: see lib/doctor/changeVisit
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const r = await changeVisit({ ctx, name: ctx.doctor.name, isDoctor: true }, id, body);
  if (!r.ok) return bad(r.error, r.status);

  const { data } = await ctx.svc.from("appointments").select(`*, patients(${PATIENT_COLS})`).eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!data) return bad("That visit wasn't found.", 404);
  return NextResponse.json({ visit: (await toVisits(ctx, [data]))[0] });
}
