import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, toVisits, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
import { runAction } from "@/lib/booking/desk";
import { has012 } from "@/lib/schema";

// GET /api/doctor/visits/:id → one of this doctor's visits (for links from other pages).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  const { data } = await ctx.svc.from("appointments").select(`*, patients(${PATIENT_COLS})`).eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!data) return bad("That visit wasn't found.", 404);
  const { count } = await ctx.svc.from("prescriptions").select("id", { count: "exact", head: true }).eq("appointment_id", id);
  return NextResponse.json({ visit: { ...(await toVisits(ctx, [data]))[0], has_rx: (count ?? 0) > 0 } });
}

// PATCH /api/doctor/visits/:id
// body: { action, … } as the front desk sends it (see lib/booking/desk), or
//       { status: "in-consultation" | "checked-out" } for the consultation itself,
//       or the older { status }, { date, time_slot }, which map onto actions.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const { data: before } = await ctx.svc.from("appointments").select("id, status").eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!before) return bad("That visit wasn't found.", 404);

  let action = typeof body.action === "string" ? body.action : "";
  if (!action && typeof body.date === "string" && typeof body.time_slot === "string") action = "move";
  if (!action && body.status !== before.status) action = actionFor(body.status, before.status);

  if (action === "open" || action === "finish") {
    if (before.status === "cancelled") return bad("This booking is cancelled. Bring it back first.", 409);
    const now = new Date().toISOString();
    const full = await has012(ctx.svc);
    const patch = action === "open"
      ? { status: "in-consultation", ...(full ? { called_at: now } : {}) }
      : { status: "checked-out", completed_at: now };
    const { error } = await ctx.svc.from("appointments").update(patch).eq("id", id).eq("doctor_id", ctx.doctor.id).eq("status", before.status);
    if (error) return bad("Couldn't save. Try again.", 500);
  } else if (action) {
    const r = await runAction({ ctx, name: ctx.doctor.name, isDoctor: true }, { ...body, action, id });
    if (!r.ok) return bad(r.error, r.status);
  } else if (body.status === undefined) {
    return bad("Nothing to change.");
  }

  const { data } = await ctx.svc.from("appointments").select(`*, patients(${PATIENT_COLS})`).eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!data) return bad("That visit wasn't found.", 404);
  return NextResponse.json({ visit: (await toVisits(ctx, [data]))[0] });
}

/** A plain status from the workspace → what has to happen to get there. */
function actionFor(to: unknown, from: string) {
  switch (to) {
    case "in-consultation": return "open";
    case "checked-out": return "finish";
    case "checked-in": return from === "in-consultation" ? "back-to-waiting" : from === "left-early" ? "undo-left-early" : "check-in";
    case "cancelled": return "cancel";
    case "no-show": return "no-show";
    case "left-early": return "left-early";
    case "scheduled": return from === "cancelled" ? "restore" : from === "no-show" ? "undo-no-show" : "undo-check-in";
    default: return "unknown";
  }
}
