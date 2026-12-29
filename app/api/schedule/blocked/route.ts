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
  const body = await req.json().catch(() => null) as { from?: unknown; to?: unknown; date?: unknown; session?: unknown; reason?: unknown; dryRun?: unknown } | null;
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
  const session = full && (body.session === 1 || body.session === 2) ? body.session : null;
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 120) : "";
  if (full && !reason) return bad("Say why, so patients know. For example: conference, Eid, unwell.");

  // Bookings in that time that are still to come.
  let q = db.from("appointments").select("id, date, time_slot").eq("doctor_id", doctorId)
    .gte("date", from).lte("date", to).eq("status", "scheduled");
  if (session) q = q.eq("session", session);
  const { data: hit } = await q.limit(1000);
  const affected = (hit ?? []) as { id: string; date: string; time_slot: string }[];
  if (body.dryRun === true) return NextResponse.json({ affected: affected.length });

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

  // Cancel the bookings in that time, free their times and tell the patients.
  if (affected.length) {
    const ids = affected.map((a) => a.id);
    const patch: Record<string, unknown> = { status: "cancelled" };
    if (full) Object.assign(patch, { cancelled_by: "chamber", cancel_reason: reason, cancelled_at: new Date().toISOString(), needs_new_day: true });
    await db.from("appointments").update(patch).in("id", ids).eq("doctor_id", doctorId);
    await Promise.all(affected.map((a) => db.from("booked_slots").delete().eq("doctor_id", doctorId).eq("date", a.date).eq("time_slot", a.time_slot)));
    if (full) {
      const lang = ctx.doctor.sms_language === "bn" ? "bn" : "en";
      await Promise.all(ids.map((id) => notifyCancelled(db, id, lang, true, reason)));
    }
  }
  return NextResponse.json({ success: true, closed: dates.length, cancelled: affected.length });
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
