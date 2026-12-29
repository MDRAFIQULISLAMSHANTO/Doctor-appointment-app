// Days off.
// POST   /api/schedule/blocked { from, to?, session?, reason, dryRun? }
//        Closes one day or a run of days, the whole day or one session (after
//        migration 012). Bookings already made in that time are cancelled by
//        the chamber and the patient is told to choose a new day. With dryRun
//        it only counts those bookings, so the doctor can see them first.
//        (The classic dashboard sends { date, reason }, which still works.)
// DELETE /api/schedule/blocked?id=… | ?group=… | ?date=…  Opens the time again.
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { clinicNow, isIsoDate, plusDays } from "@/lib/booking/slots";
import { notifyCancelled } from "@/lib/sms";

const MAX_DAYS = 62;

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => null) as { from?: unknown; to?: unknown; date?: unknown; session?: unknown; reason?: unknown; dryRun?: unknown; expect?: unknown } | null;
  if (!body) return bad("Choose a day.");
  const full = await has012(ctx.svc);
  const db = ctx.svc;
  const doctorId = ctx.doctor.id;

  const from = body.from ?? body.date;
  const to = body.to ?? from;
  if (!isIsoDate(from) || !isIsoDate(to)) return bad("Choose a day.");
  if (from < clinicNow().date) return bad("Choose today or a later day.");
  if (to < from) return bad("The last day must be on or after the first day.");
  const dates: string[] = [];
  for (let d = from; d <= to; d = plusDays(d, 1)) {
    dates.push(d);
    if (dates.length > MAX_DAYS) return bad(`Close at most ${MAX_DAYS} days at a time.`);
  }
  const wantsSession = body.session === 1 || body.session === 2;
  // Never widen "one session" to the whole day when the database can't say sessions yet.
  if (wantsSession && !full) return bad("Closing one session isn't ready yet. Try again in a minute.", 503);
  const session = wantsSession ? (body.session as 1 | 2) : null;
  // One line of plain text, shown on the patient's booking page.
  const reason = typeof body.reason === "string" ? body.reason.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) : "";
  if (full && !reason) return bad("Say why, so patients know. For example: conference, Eid, unwell.");

  // Bookings in that time that are still to come.
  let q = db.from("appointments").select("id, date, time_slot").eq("doctor_id", doctorId)
    .gte("date", from).lte("date", to).eq("status", "scheduled");
  if (session) q = q.eq("session", session);
  const { data: hit } = await q.limit(1000);
  const affected = (hit ?? []) as { id: string; date: string; time_slot: string }[];
  if (body.dryRun === true) return NextResponse.json({ affected: affected.length });
  // More bookings came in since the doctor confirmed: ask again with the new number.
  const expected = typeof body.expect === "number" ? body.expect : 0;
  if (affected.length > expected) {
    return NextResponse.json({ error: "More patients have booked in that time since you checked.", affected: affected.length }, { status: 409 });
  }

  // Write the closed days.
  const group = full && dates.length > 1 ? randomUUID() : null;
  if (full) {
    const { data: existing } = await db.from("doctor_blocked_dates").select("id, date, session")
      .eq("doctor_id", doctorId).gte("date", from).lte("date", to);
    const rowsNow = (existing ?? []) as { id: string; date: string; session: number | null }[];
    const wholeDay = new Set(rowsNow.filter((r) => r.session === null).map((r) => r.date));
    const replace = rowsNow.filter((r) => (session === null ? true : r.session === session && !wholeDay.has(r.date)));
    if (replace.length) await db.from("doctor_blocked_dates").delete().in("id", replace.map((r) => r.id));
    const rows = dates
      .filter((d) => session === null || !wholeDay.has(d))
      .map((d) => ({ doctor_id: doctorId, date: d, session, reason, kind: "off", group_id: group }));
    if (rows.length) {
      const { error } = await db.from("doctor_blocked_dates").insert(rows);
      if (error) return bad("Couldn't close those days. Try again.", 500);
    }
  } else {
    await db.from("doctor_blocked_dates").delete().eq("doctor_id", doctorId).in("date", dates);
    const { error } = await db.from("doctor_blocked_dates").insert(dates.map((d) => ({ doctor_id: doctorId, date: d, reason: reason || null })));
    if (error) return bad("Couldn't close those days. Try again.", 500);
  }

  // Cancel the bookings in that time that are still waiting. The update repeats
  // the same conditions, so a visit that was checked in meanwhile is left alone;
  // only the rows it really changed have their times freed and patients told.
  let cancelled: { id: string; date: string; time_slot: string }[] = [];
  if (affected.length) {
    const patch: Record<string, unknown> = { status: "cancelled" };
    if (full) Object.assign(patch, { cancelled_by: "chamber", cancel_reason: reason, cancelled_at: new Date().toISOString(), needs_new_day: true });
    let u = db.from("appointments").update(patch).eq("doctor_id", doctorId).eq("status", "scheduled").gte("date", from).lte("date", to);
    if (session) u = u.eq("session", session);
    const { data, error } = await u.select("id, date, time_slot");
    if (error) return bad("The days are closed, but the bookings in them couldn't be cancelled. Try again.", 500);
    cancelled = (data ?? []) as typeof cancelled;
    await Promise.all(cancelled.map((a) => db.from("booked_slots").delete().eq("doctor_id", doctorId).eq("date", a.date).eq("time_slot", a.time_slot)));
    if (full) {
      const lang = ctx.doctor.sms_language === "bn" ? "bn" : "en";
      // The doctor's own words stay on the booking page; the text message uses
      // only our fixed wording and the booking link.
      await Promise.all(cancelled.map((a) => notifyCancelled(db, a.id, lang, true)));
    }
  }
  return NextResponse.json({ success: true, closed: dates.length, cancelled: cancelled.length });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const p = new URL(req.url).searchParams;
  const id = p.get("id");
  const group = p.get("group");
  const date = p.get("date");
  const uuid = /^[0-9a-f-]{36}$/i;
  let q = ctx.svc.from("doctor_blocked_dates").delete().eq("doctor_id", ctx.doctor.id);
  if (id && uuid.test(id)) q = q.eq("id", id);
  else if (group && uuid.test(group) && (await has012(ctx.svc))) q = q.eq("group_id", group);
  else if (isIsoDate(date)) q = q.eq("date", date);
  else return bad("Choose the day to open again.");
  const { error } = await q;
  if (error) return bad("Couldn't open that day again. Try again.", 500);
  return NextResponse.json({ success: true });
}
