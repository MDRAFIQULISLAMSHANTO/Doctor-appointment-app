// Server-only booking: what's free, and taking a slot. Both public booking
// routes (guest and signed-in patient) go through bookSlot().
//
// Rules from the design (Patient journey 4.x):
// - today up to 30 days ahead; one patient at each time; serials start again
//   in each session (morning and evening);
// - a day off can close the whole day or one session;
// - a paused or unpublished page takes no bookings;
// - when the month reaches the plan's limit, that month closes online (the
//   desk can still add patients) and the next month can still be booked;
// - at most three upcoming bookings on one number, and one a day per patient.
import "server-only";
import { randomBytes } from "node:crypto";
import { phoneVariants } from "@/lib/auth/identity";
import type { createServiceClient } from "@/lib/supabase/server";
import { feesOf } from "@/lib/fees";
import { fullMonths, monthOf, nextMonthStart } from "@/lib/plans";
import { has012 } from "@/lib/schema";
import { BOOK_AHEAD_DAYS, clinicNow, DEFAULT_SCHEDULE, isIsoDate, plusDays, sessionOfTime, slotsFor, weekday, type DayAvailability, type DaySchedule, type Slot } from "./slots";

type Db = ReturnType<typeof createServiceClient>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type ScheduleRow = DaySchedule & { day_of_week: string };
export type Closure = { date: string; session: number | null; reason: string | null };

/** The doctor's week, with defaults for days they haven't saved. */
export async function weekSchedule(db: Db, doctorId: string): Promise<Record<string, DaySchedule>> {
  const { data } = await db.from("doctor_schedule").select("*").eq("doctor_id", doctorId);
  return { ...DEFAULT_SCHEDULE, ...Object.fromEntries(((data ?? []) as ScheduleRow[]).map((r) => [r.day_of_week, r])) };
}

/** Days off between two dates. `session` null means the whole day. */
export async function closures(db: Db, doctorId: string, from: string, to: string): Promise<Closure[]> {
  const { data } = await db.from("doctor_blocked_dates").select("*").eq("doctor_id", doctorId).gte("date", from).lte("date", to).limit(500);
  return ((data ?? []) as Row[]).map((r) => ({ date: r.date, session: r.session ?? null, reason: r.reason ?? null }));
}

function closedOn(list: Closure[], date: string) {
  const rows = list.filter((c) => c.date === date);
  return { whole: rows.some((c) => c.session === null), sessions: new Set(rows.filter((c) => c.session !== null).map((c) => c.session as number)) };
}

export async function daySlots(db: Db, doctorId: string, date: string): Promise<{ closed: boolean; slots: Slot[]; schedule: DaySchedule; closedSessions: number[] }> {
  const [week, off, booked] = await Promise.all([
    weekSchedule(db, doctorId),
    closures(db, doctorId, date, date),
    db.from("booked_slots").select("time_slot").eq("doctor_id", doctorId).eq("date", date),
  ]);
  const schedule = week[weekday(date)];
  const c = closedOn(off, date);
  if (c.whole || !schedule.is_open) return { closed: true, slots: [], schedule, closedSessions: [] };
  const taken = new Set<string>((booked.data ?? []).map((r: { time_slot: string }) => r.time_slot));
  const slots = slotsFor(date, schedule, taken, clinicNow(), c.sessions);
  return { closed: slots.length === 0, slots, schedule, closedSessions: [...c.sessions] };
}

/** Why online booking is closed for a day, if it is. */
export type ClosedReason = "paused" | "unpublished" | "limit";

/** Free places for each of the next 30 days, plus the week's hours. */
export async function availability(db: Db, doctor: Row) {
  const now = clinicNow();
  const last = plusDays(now.date, BOOK_AHEAD_DAYS - 1);
  const [week, off, booked] = await Promise.all([
    weekSchedule(db, doctor.id),
    closures(db, doctor.id, now.date, last),
    db.from("booked_slots").select("date, time_slot").eq("doctor_id", doctor.id).gte("date", now.date).lte("date", last).limit(5000),
  ]);
  const taken = new Map<string, Set<string>>();
  for (const r of (booked.data ?? []) as { date: string; time_slot: string }[]) {
    if (!taken.has(r.date)) taken.set(r.date, new Set());
    taken.get(r.date)!.add(r.time_slot);
  }
  const dates = Array.from({ length: BOOK_AHEAD_DAYS }, (_, i) => plusDays(now.date, i));
  const full = await fullMonths(db, { id: doctor.id, plan: doctor.plan, plan_until: doctor.plan_until }, dates.map(monthOf));
  const days: DayAvailability[] = dates.map((date) => {
    const s = week[weekday(date)];
    const c = closedOn(off, date);
    if (c.whole || !s.is_open) return { date, open: false, free: 0 };
    const slots = slotsFor(date, s, taken.get(date) ?? new Set(), now, c.sessions);
    if (!slots.length) return { date, open: false, free: 0 };
    if (full.has(monthOf(date))) return { date, open: true, free: 0, limit: true };
    return { date, open: true, free: slots.filter((x) => x.available && !x.past).length };
  });
  const paused = doctor.bookings_paused === true;
  const unpublished = doctor.published === false;
  return {
    today: now.date,
    week,
    days,
    closures: off,
    blocked: [...new Set(off.filter((c) => c.session === null).map((c) => c.date))].sort(),
    closed: (unpublished ? "unpublished" : paused ? "paused" : null) as ClosedReason | null,
    fullMonths: [...full].map((m) => ({ month: m, reopens: nextMonthStart(m) })),
  };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const newToken = () => randomBytes(16).toString("base64url");

type Booked = { ok: true; appointment: { id: string; serial_number: number; date: string; time_slot: string; manage_token: string | null; visit_type: string } };
type Refused = { ok: false; error: string; status: number; code?: string };

/**
 * Books one slot. `who` is the patient or guest columns; `phone` is the number
 * it is booked on (for the three-a-number rule). The slot row goes in first:
 * it is unique per doctor, date and time, so two people can't get the same
 * time even when they confirm at the same moment.
 */
export async function bookSlot(
  db: Db,
  body: Record<string, unknown>,
  who: Record<string, unknown>,
  person: { phone: string; patientId?: string | null; name?: string | null },
): Promise<Booked | Refused> {
  const refuse = (error: string, status = 400, code?: string): Refused => ({ ok: false, error, status, code });
  const bn = body.lang === "bn";
  const t = (en: string, b: string) => (bn ? b : en);
  const doctor_id = text(body.doctor_id, 60);
  const time_slot = text(body.time_slot, 10);
  const date = body.date;
  if (!doctor_id || !time_slot || !isIsoDate(date)) return refuse(t("Choose a date and time.", "দিন ও সময় বেছে নিন।"));
  const today = clinicNow().date;
  if (date < today || date > plusDays(today, BOOK_AHEAD_DAYS - 1)) return refuse(t("Choose a date in the next 30 days.", "আগামী ৩০ দিনের মধ্যে একটি দিন বেছে নিন।"));

  const { data: doctor } = await db.from("doctors").select("*").eq("id", doctor_id).eq("active", true).maybeSingle();
  if (!doctor) return refuse(t("This doctor isn't taking online bookings.", "এই চিকিৎসক এখন অনলাইনে বুকিং নিচ্ছেন না।"), 404);
  if (doctor.published === false) return refuse(t("This page isn't published yet.", "এই পেজ এখনও প্রকাশ হয়নি।"), 409, "unpublished");
  if (doctor.bookings_paused === true) return refuse(t("New bookings are paused. Call the chamber.", "নতুন বুকিং এখন বন্ধ। চেম্বারে ফোন করুন।"), 409, "paused");

  const full = await fullMonths(db, doctor as Row & { id: string }, [monthOf(date)]);
  if (full.size) return refuse(t("Online booking for this month is closed. Choose a day next month, or call the chamber.", "এই মাসের অনলাইন বুকিং বন্ধ। পরের মাসের দিন বেছে নিন, বা চেম্বারে ফোন করুন।"), 409, "limit");

  const day = await daySlots(db, doctor_id, date);
  if (day.closed) return refuse(t("The chamber is closed that day. Choose another date.", "সেদিন চেম্বার বন্ধ। অন্য দিন বেছে নিন।"), 409, "day-closed");
  const slot = day.slots.find((s) => s.slot === time_slot);
  if (!slot || slot.past) return refuse(t("That time isn't available. Choose another.", "এই সময়টি পাওয়া যাচ্ছে না। অন্য সময় বেছে নিন।"), 409, "taken");
  if (!slot.available) return refuse(t("Someone just took that time. Choose another.", "এইমাত্র কেউ সময়টি নিয়েছেন। অন্য সময় বেছে নিন।"), 409, "taken");

  // Three upcoming bookings on one number, one a day per patient.
  // Asked for by number, so a busy doctor's long list can't hide any of them.
  const forms = phoneVariants(person.phone);
  const coming = (cols: string) => db.from("appointments").select(cols).eq("doctor_id", doctor_id).gte("date", today).in("status", ["scheduled", "checked-in"]).limit(20);
  const found = await Promise.all([
    ...(forms.length ? [coming("id, date, patient_id, guest_name").in("guest_phone", forms), coming("id, date, patient_id, guest_name, patients!inner(phone)").in("patients.phone", forms)] : []),
    ...(person.patientId ? [coming("id, date, patient_id, guest_name").eq("patient_id", person.patientId)] : []),
  ]);
  if (found.some((r) => r.error)) return refuse(t("Couldn't book it. Try again.", "বুক করা যায়নি। আবার চেষ্টা করুন।"), 500);
  const mine = [...new Map(found.flatMap((r) => (r.data ?? []) as unknown as Row[]).map((a) => [a.id as string, a])).values()];
  if (mine.length >= 3) return refuse(t("This number already has three bookings coming up. Come to those first, or call the chamber.", "এই নম্বরে আগে থেকেই তিনটি বুকিং আছে। সেগুলো শেষ করুন, বা চেম্বারে ফোন করুন।"), 409, "too-many");
  const sameName = (a: Row) => (person.name ?? "").trim().toLowerCase() !== "" && String(a.guest_name ?? "").trim().toLowerCase() === (person.name ?? "").trim().toLowerCase();
  if (mine.some((a) => a.date === date && ((person.patientId && a.patient_id === person.patientId) || sameName(a))))
    return refuse(t("This patient is already booked that day.", "এই রোগীর সেদিন আগে থেকেই বুকিং আছে।"), 409, "same-day");

  const hold = await db.from("booked_slots").insert({ doctor_id, date, time_slot });
  if (hold.error) return hold.error.code === "23505" ? refuse(t("Someone just took that time. Choose another.", "এইমাত্র কেউ সময়টি নিয়েছেন। অন্য সময় বেছে নিন।"), 409, "taken") : refuse(t("Couldn't book it. Try again.", "বুক করা যায়নি। আবার চেষ্টা করুন।"), 500);

  const v12 = await has012(db);
  const session = sessionOfTime(day.schedule, time_slot);
  let serialQ = db.from("appointments").select("serial_number").eq("doctor_id", doctor_id).eq("date", date);
  if (v12) serialQ = serialQ.eq("session", session);
  const { data: last } = await serialQ.order("serial_number", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();

  const fees = feesOf(doctor);
  const fee = fees.find((f) => f.id === body.service_id) ?? fees.find((f) => f.name === body.service) ?? fees[0];
  const online = body.visit_type === "online" && (doctor.online_visits === true || !v12);
  const keepHealth = body.keep_health !== false;
  const row: Row = {
    ...who,
    doctor_id,
    date,
    time_slot,
    service: fee?.name || text(body.service, 160) || "Consultation",
    visit_type: online ? "online" : "in-person",
    problem_text: keepHealth ? text(body.problem_text, 2000) || null : null,
    notes: text(body.notes, 1000) || null,
    serial_number: (last?.serial_number ?? 0) + 1,
    ...(fee && fee.fee !== null ? { fee: fee.fee } : {}),
  };
  if (v12) {
    row.session = session;
    row.manage_token = newToken();
    if (online) row.video_room = newToken();
  }
  const { data, error } = await db.from("appointments").insert(row).select("id, serial_number, date, time_slot, visit_type").single();
  if (error || !data) {
    await db.from("booked_slots").delete().eq("doctor_id", doctor_id).eq("date", date).eq("time_slot", time_slot);
    return refuse(t("Couldn't book it. Try again.", "বুক করা যায়নি। আবার চেষ্টা করুন।"), 500);
  }
  return { ok: true, appointment: { ...data, manage_token: (row.manage_token as string) ?? null } };
}
