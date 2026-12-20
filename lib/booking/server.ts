// Server-only booking: what's free, and taking a slot. Both public booking
// routes (guest and signed-in patient) go through bookSlot().
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";
import { BOOK_AHEAD_DAYS, clinicNow, DEFAULT_SCHEDULE, isIsoDate, plusDays, slotsFor, weekday, type DayAvailability, type DaySchedule, type Slot } from "./slots";

type Db = ReturnType<typeof createServiceClient>;
type ScheduleRow = DaySchedule & { day_of_week: string };

/** The doctor's week, with defaults for days they haven't saved. */
export async function weekSchedule(db: Db, doctorId: string): Promise<Record<string, DaySchedule>> {
  const { data } = await db.from("doctor_schedule").select("day_of_week, is_open, start_time, end_time, slot_minutes").eq("doctor_id", doctorId);
  return { ...DEFAULT_SCHEDULE, ...Object.fromEntries(((data ?? []) as ScheduleRow[]).map((r) => [r.day_of_week, r])) };
}

export async function daySlots(db: Db, doctorId: string, date: string): Promise<{ closed: boolean; slots: Slot[]; schedule: DaySchedule }> {
  const [week, blocked, booked] = await Promise.all([
    weekSchedule(db, doctorId),
    db.from("doctor_blocked_dates").select("date").eq("doctor_id", doctorId).eq("date", date).maybeSingle(),
    db.from("booked_slots").select("time_slot").eq("doctor_id", doctorId).eq("date", date),
  ]);
  const schedule = week[weekday(date)];
  if (blocked.data || !schedule.is_open) return { closed: true, slots: [], schedule };
  const taken = new Set<string>((booked.data ?? []).map((r: { time_slot: string }) => r.time_slot));
  return { closed: false, slots: slotsFor(date, schedule, taken), schedule };
}

/** Free places for each of the next 30 days, plus the week's hours. */
export async function availability(db: Db, doctorId: string) {
  const now = clinicNow();
  const last = plusDays(now.date, BOOK_AHEAD_DAYS - 1);
  const [week, blocked, booked] = await Promise.all([
    weekSchedule(db, doctorId),
    db.from("doctor_blocked_dates").select("date").eq("doctor_id", doctorId).gte("date", now.date).lte("date", last),
    db.from("booked_slots").select("date, time_slot").eq("doctor_id", doctorId).gte("date", now.date).lte("date", last).limit(5000),
  ]);
  const off = new Set<string>((blocked.data ?? []).map((r: { date: string }) => r.date));
  const taken = new Map<string, Set<string>>();
  for (const r of (booked.data ?? []) as { date: string; time_slot: string }[]) {
    if (!taken.has(r.date)) taken.set(r.date, new Set());
    taken.get(r.date)!.add(r.time_slot);
  }
  const days: DayAvailability[] = Array.from({ length: BOOK_AHEAD_DAYS }, (_, i) => {
    const date = plusDays(now.date, i);
    const s = week[weekday(date)];
    if (off.has(date) || !s.is_open) return { date, open: false, free: 0 };
    return { date, open: true, free: slotsFor(date, s, taken.get(date) ?? new Set(), now).filter((x) => x.available && !x.past).length };
  });
  return { today: now.date, week, days, blocked: [...off].sort() };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

type Booked = { ok: true; appointment: { id: string; serial_number: number; date: string; time_slot: string } };
type Refused = { ok: false; error: string; status: number };

/**
 * Books one slot. `who` is the patient or guest columns. The slot row goes in
 * first: it is unique per doctor, date and time, so two people can't get the
 * same time even when they confirm at the same moment.
 */
export async function bookSlot(db: Db, body: Record<string, unknown>, who: Record<string, unknown>): Promise<Booked | Refused> {
  const refuse = (error: string, status = 400): Refused => ({ ok: false, error, status });
  const doctor_id = text(body.doctor_id, 60);
  const time_slot = text(body.time_slot, 10);
  const date = body.date;
  if (!doctor_id || !time_slot || !isIsoDate(date)) return refuse("Choose a date and time.");
  const today = clinicNow().date;
  if (date < today || date > plusDays(today, BOOK_AHEAD_DAYS)) return refuse("Choose a date in the next 30 days.");

  const { data: doctor } = await db.from("doctors").select("id").eq("id", doctor_id).eq("active", true).maybeSingle();
  if (!doctor) return refuse("This doctor isn't taking online bookings.", 404);

  const day = await daySlots(db, doctor_id, date);
  if (day.closed) return refuse("The chamber is closed that day. Choose another date.", 409);
  const slot = day.slots.find((s) => s.slot === time_slot);
  if (!slot || slot.past) return refuse("That time isn't available. Choose another.", 409);
  if (!slot.available) return refuse("Someone just took that time. Choose another.", 409);

  const hold = await db.from("booked_slots").insert({ doctor_id, date, time_slot });
  if (hold.error) return hold.error.code === "23505" ? refuse("Someone just took that time. Choose another.", 409) : refuse("Couldn't book it. Try again.", 500);

  const { data: last } = await db
    .from("appointments")
    .select("serial_number")
    .eq("doctor_id", doctor_id)
    .eq("date", date)
    .order("serial_number", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await db
    .from("appointments")
    .insert({
      ...who,
      doctor_id,
      date,
      time_slot,
      service: text(body.service, 160) || "Consultation",
      visit_type: body.visit_type === "online" ? "online" : "in-person",
      problem_text: text(body.problem_text, 2000),
      notes: text(body.notes, 1000),
      serial_number: (last?.serial_number ?? 0) + 1,
    })
    .select("id, serial_number, date, time_slot")
    .single();
  if (error || !data) {
    await db.from("booked_slots").delete().eq("doctor_id", doctor_id).eq("date", date).eq("time_slot", time_slot);
    return refuse("Couldn't book it. Try again.", 500);
  }
  return { ok: true, appointment: data };
}
