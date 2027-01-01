// POST /api/b/<token>/move { date, time_slot, lang } — the patient moves the
// booking to another time (Patient journey 5.1–5.7). Up to 1 hour before,
// at most twice. The new time is held first, then the old one let go, so
// the patient never ends up with neither.
import { NextRequest, NextResponse } from "next/server";
import { freeSlot } from "@/lib/booking/desk";
import { CHANGE_CUTOFF_MINUTES, MAX_MOVES, findByToken, minutesUntil } from "@/lib/booking/manage";
import { daySlots, newToken } from "@/lib/booking/server";
import { BOOK_AHEAD_DAYS, clinicNow, isIsoDate, plusDays, sessionOfTime } from "@/lib/booking/slots";
import { fullMonths, monthOf } from "@/lib/plans";
import { notifyMoved } from "@/lib/sms";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = await req.json().catch(() => ({}));
  const bn = body.lang === "bn";
  const t = (en: string, b: string) => (bn ? b : en);
  const no = (error: string, status = 409, code?: string) => NextResponse.json({ error, code }, { status });

  const db = createServiceClient();
  const found = await findByToken(db, token);
  if (!found) return no(t("This booking link isn't right.", "বুকিংয়ের লিংকটি সঠিক নয়।"), 404);
  const { a, d } = found;
  if (a.status !== "scheduled") return no(t("This visit can't be moved now.", "এই ভিজিট এখন সরানো যাবে না।"));
  if (minutesUntil(a.date, a.time_slot) < CHANGE_CUTOFF_MINUTES) return no(t("It's less than 1 hour to your time. Call the chamber to change it.", "আপনার সময়ের ১ ঘণ্টারও কম বাকি। বদলাতে চেম্বারে ফোন করুন।"), 409, "too-late");
  if (Number(a.moved_count ?? 0) >= MAX_MOVES) return no(t("This booking has been moved twice already. Call the chamber to change it again.", "এই বুকিং আগেই দুবার সরানো হয়েছে। আবার বদলাতে চেম্বারে ফোন করুন।"), 409, "moves");
  if (d.bookings_paused === true) return no(t("The chamber isn't taking new bookings right now. Call them to change your time.", "চেম্বার এখন নতুন বুকিং নিচ্ছে না। সময় বদলাতে ফোন করুন।"), 409, "paused");

  const date = body.date;
  const slot = typeof body.time_slot === "string" ? body.time_slot.trim().slice(0, 10) : "";
  const today = clinicNow().date;
  if (!isIsoDate(date) || !slot || date < today || date > plusDays(today, BOOK_AHEAD_DAYS - 1)) return no(t("Choose a day and time in the next 30 days.", "আগামী ৩০ দিনের মধ্যে দিন ও সময় বেছে নিন।"), 400);
  if (date === a.date && slot === a.time_slot) return NextResponse.json({ ok: true });
  if (monthOf(date) !== monthOf(a.date) && (await fullMonths(db, d as { id: string }, [monthOf(date)])).size)
    return no(t("Online booking for that month is closed. Choose another day.", "সেই মাসের অনলাইন বুকিং বন্ধ। অন্য দিন বেছে নিন।"), 409, "limit");

  const day = await daySlots(db, a.doctor_id, date);
  const s = day.slots.find((x) => x.slot === slot);
  if (day.closed || !s || s.past || !s.available) return no(t("Someone just took that time. Choose another.", "এইমাত্র কেউ সময়টি নিয়েছেন। অন্য সময় বেছে নিন।"), 409, "taken");

  const hold = await db.from("booked_slots").insert({ doctor_id: a.doctor_id, date, time_slot: slot });
  if (hold.error) return hold.error.code === "23505" ? no(t("Someone just took that time. Choose another.", "এইমাত্র কেউ সময়টি নিয়েছেন। অন্য সময় বেছে নিন।"), 409, "taken") : no(t("Couldn't move it. Try again.", "সরানো যায়নি। আবার চেষ্টা করুন।"), 500);

  const session = sessionOfTime(day.schedule, slot);
  const { data: last } = await db.from("appointments").select("serial_number").eq("doctor_id", a.doctor_id).eq("date", date).eq("session", session)
    .order("serial_number", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  // Only if nothing changed since it was read: two moves at once, or a cancel,
  // must not leave a time held for nobody.
  const { data: moved, error } = await db
    .from("appointments")
    .update({ date, time_slot: slot, session, serial_number: (last?.serial_number ?? 0) + 1, moved_count: Number(a.moved_count ?? 0) + 1, needs_new_day: false, ...(a.video_room ? { video_room: newToken() } : {}) })
    .eq("id", a.id)
    .eq("status", "scheduled")
    .eq("date", a.date)
    .eq("time_slot", a.time_slot)
    .select("id");
  if (error || !moved?.length) {
    await db.from("booked_slots").delete().eq("doctor_id", a.doctor_id).eq("date", date).eq("time_slot", slot);
    return error
      ? no(t("Couldn't move it. Try again.", "সরানো যায়নি। আবার চেষ্টা করুন।"), 500)
      : no(t("This booking just changed. Refresh the page.", "বুকিংটি এইমাত্র বদলেছে। পেজটি রিফ্রেশ করুন।"));
  }
  await freeSlot(db, a.doctor_id, a.date, a.time_slot);
  await notifyMoved(db, a.id, bn ? "bn" : "en", false);
  return NextResponse.json({ ok: true });
}
