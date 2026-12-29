// Booking rules with no database: opening hours → time slots. Times are the
// clinic's (Asia/Dhaka) and written like "9:30 AM".

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** How far ahead a patient can book. */
export const BOOK_AHEAD_DAYS = 30;

export type DaySchedule = {
  is_open: boolean;
  start_time: string;
  end_time: string;
  slot_minutes: number | null;
  /** A second session the same day, like a morning and an evening (migration 012). */
  second_start?: string | null;
  second_end?: string | null;
};
export type Slot = { slot: string; available: boolean; past?: boolean; session?: number };
export type Session = { n: 1 | 2; start: string; end: string };
export type DayAvailability = { date: string; open: boolean; free: number; limit?: boolean };

/** Used for any weekday the doctor hasn't saved hours for. */
export const DEFAULT_SCHEDULE: Record<string, DaySchedule> = {
  Sun: { is_open: true, start_time: "9:00 AM", end_time: "12:00 PM", slot_minutes: 30 },
  Mon: { is_open: true, start_time: "9:00 AM", end_time: "5:00 PM", slot_minutes: 30 },
  Tue: { is_open: true, start_time: "9:00 AM", end_time: "5:00 PM", slot_minutes: 30 },
  Wed: { is_open: true, start_time: "9:00 AM", end_time: "5:00 PM", slot_minutes: 30 },
  Thu: { is_open: true, start_time: "9:00 AM", end_time: "5:00 PM", slot_minutes: 30 },
  Fri: { is_open: false, start_time: "—", end_time: "—", slot_minutes: 30 },
  Sat: { is_open: true, start_time: "9:00 AM", end_time: "2:00 PM", slot_minutes: 30 },
};

export function parseTime(t: string): number {
  const [time, period] = t.trim().split(" ");
  const [h, m] = time.split(":").map(Number);
  let hours = h;
  if (period === "PM" && h !== 12) hours += 12;
  if (period === "AM" && h === 12) hours = 0;
  return hours * 60 + (m ?? 0);
}

export function minutesToLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const period = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(mins % 60).padStart(2, "0")} ${period}`;
}

/** The sessions of one day: the main one, and a second one when it is set. */
export function sessionsOf(s: DaySchedule): Session[] {
  if (!s.is_open) return [];
  const out: Session[] = [];
  const ok = (a?: string | null, b?: string | null) => !!a && !!b && Number.isFinite(parseTime(a)) && Number.isFinite(parseTime(b)) && parseTime(b) > parseTime(a);
  if (ok(s.start_time, s.end_time)) out.push({ n: 1, start: s.start_time, end: s.end_time });
  if (ok(s.second_start, s.second_end)) out.push({ n: 2, start: s.second_start!, end: s.second_end! });
  return out;
}

/** Every bookable time of the day, with the session it belongs to. */
export function sessionSlots(s: DaySchedule): { slot: string; session: 1 | 2 }[] {
  const step = Math.max(5, s.slot_minutes ?? 30);
  const out: { slot: string; session: 1 | 2 }[] = [];
  for (const sess of sessionsOf(s)) {
    const end = parseTime(sess.end);
    for (let t = parseTime(sess.start); t + step <= end; t += step) out.push({ slot: minutesToLabel(t), session: sess.n });
  }
  return out;
}

export function generateSlots(s: DaySchedule): string[] {
  return sessionSlots(s).map((x) => x.slot);
}

/** A real calendar date written YYYY-MM-DD. */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function plusDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const weekday = (iso: string) => DAY_NAMES[new Date(iso + "T00:00:00Z").getUTCDay()];

/** Today's date and minutes since midnight at the clinic, wherever the server is. */
export function clinicNow(now = new Date()): { date: string; minutes: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** The session a time belongs to (1 when it is outside both). */
export function sessionOfTime(s: DaySchedule, t: string): 1 | 2 {
  const m = parseTime(t);
  const second = sessionsOf(s).find((x) => x.n === 2);
  return second && m >= parseTime(second.start) && m < parseTime(second.end) ? 2 : 1;
}

/**
 * Slots for one day. Booked ones stay in the list; ones already gone by are
 * marked past. Sessions in `closed` (days off for one session) are left out.
 */
export function slotsFor(date: string, schedule: DaySchedule, booked: Set<string>, now = clinicNow(), closed: Set<number> = new Set()): Slot[] {
  return sessionSlots(schedule)
    .filter((x) => !closed.has(x.session))
    .map(({ slot, session }) => {
      const past = date < now.date || (date === now.date && parseTime(slot) <= now.minutes);
      return { slot, session, available: !booked.has(slot), ...(past ? { past: true } : {}) };
    });
}
