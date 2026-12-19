import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, toVisits, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
import type { VisitStatus } from "@/lib/doctor/types";

const ALLOWED: VisitStatus[] = ["scheduled", "checked-in", "in-consultation", "checked-out", "cancelled", "no-show"];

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

// PATCH /api/doctor/visits/:id   body: { status?, date?, time_slot?, fee? }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const patch: Record<string, unknown> = {};
  if (body.status !== undefined) {
    if (!ALLOWED.includes(body.status)) return bad("Unknown status.");
    patch.status = body.status;
    const now = new Date().toISOString();
    if (body.status === "checked-in") patch.checked_in_at = now;
    if (body.status === "checked-out") patch.completed_at = now;
  }
  if (typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) patch.date = body.date;
  if (typeof body.time_slot === "string" && body.time_slot.trim()) patch.time_slot = body.time_slot.trim();
  if (body.fee !== undefined && Number.isFinite(Number(body.fee))) patch.fee = Math.max(0, Math.round(Number(body.fee)));
  if (Object.keys(patch).length === 0) return bad("Nothing to change.");

  const { data: before } = await ctx.svc.from("appointments").select("date, time_slot, status").eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!before) return bad("That visit wasn't found.", 404);

  // Keep the online slot list honest: a moved booking takes its new slot,
  // a cancelled one frees its old slot.
  const moved = (patch.date && patch.date !== before.date) || (patch.time_slot && patch.time_slot !== before.time_slot);
  const freed = patch.status === "cancelled" && before.status !== "cancelled";
  if (moved) {
    const date = (patch.date as string) ?? before.date;
    const time = (patch.time_slot as string) ?? before.time_slot;
    const { data: taken } = await ctx.svc.from("booked_slots").select("id").eq("doctor_id", ctx.doctor.id).eq("date", date).eq("time_slot", time).maybeSingle();
    if (taken) return bad(`${time} on that day is already booked. Pick another time.`, 409);
  }

  const { data, error } = await ctx.svc
    .from("appointments")
    .update(patch)
    .eq("id", id)
    .eq("doctor_id", ctx.doctor.id)
    .select(`*, patients(${PATIENT_COLS})`)
    .maybeSingle();
  if (error) return bad(error.message, 500);
  if (!data) return bad("That visit wasn't found.", 404);

  if (moved || freed) {
    // Free the old slot only if no other live booking still holds it.
    const { count } = await ctx.svc
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("doctor_id", ctx.doctor.id)
      .eq("date", before.date)
      .eq("time_slot", before.time_slot)
      .not("status", "in", "(cancelled,no-show)");
    if (!count) await ctx.svc.from("booked_slots").delete().eq("doctor_id", ctx.doctor.id).eq("date", before.date).eq("time_slot", before.time_slot);
  }
  if (moved && data.status !== "cancelled") {
    await ctx.svc.from("booked_slots").insert({ doctor_id: ctx.doctor.id, date: data.date, time_slot: data.time_slot });
  }
  return NextResponse.json({ visit: (await toVisits(ctx, [data]))[0] });
}
