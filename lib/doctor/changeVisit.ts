// A change to a visit from the doctor's own screen: opening and finishing it
// here, everything else through the same actions as the front desk.
import "server-only";
import { realId, runAction, whenOf, type Actor, type Done } from "@/lib/booking/desk";
import { has012 } from "@/lib/schema";

// body: { action, … } as the front desk sends it (see lib/booking/desk), or
//       { status: "in-consultation" | "checked-out" } for the consultation itself,
//       or the older { status }, { date, time_slot }, which map onto actions.
export async function changeVisit(a: Actor, visitId: unknown, body: Record<string, unknown>): Promise<Done> {
  const db = a.ctx.svc;
  const no = (error: string, status = 400): Done => ({ ok: false, error, status });
  const id = await realId(db, a.ctx.doctor.id, visitId);
  const { data: before } = id ? await db.from("appointments").select("id, status").eq("id", id).eq("doctor_id", a.ctx.doctor.id).maybeSingle() : { data: null };
  if (!id || !before) return no("That visit wasn't found.", 404);

  let action = typeof body.action === "string" ? body.action : "";
  if (!action && typeof body.date === "string" && typeof body.time_slot === "string") action = "move";
  if (!action && body.status !== before.status) action = actionFor(body.status, before.status);

  if (action === "open" || action === "finish") {
    if (before.status === "cancelled") return no("This booking is cancelled. Bring it back first.", 409);
    // Opened offline, and finished since: it stays finished.
    if (a.late && before.status === "checked-out") return { ok: true, id };
    const now = whenOf(a).toISOString();
    const full = await has012(db);
    const patch = action === "open"
      ? { status: "in-consultation", ...(full ? { called_at: now } : {}) }
      : { status: "checked-out", completed_at: now };
    const { error } = await db.from("appointments").update(patch).eq("id", id).eq("doctor_id", a.ctx.doctor.id).eq("status", before.status);
    return error ? no("Couldn't save. Try again.", 500) : { ok: true, id };
  }
  if (action) return runAction(a, { ...body, action, id });
  return body.status === undefined ? no("Nothing to change.") : { ok: true, id };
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
