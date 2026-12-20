// Booking rules with no database: opening hours → time slots. Times are the
// clinic's (Asia/Dhaka) and written like "9:30 AM".

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** How far ahead a patient can book. */
export const BOOK_AHEAD_DAYS = 30;

export type DaySchedule = { is_open: boolean; start_time: string; end_time: string; slot_minutes: number | null };
export type Slot = { slot: string; available: boolean; past?: boolean };
export type DayAvailability = { date: string; open: boolean; free: number };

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

export function generateSlots(s: DaySchedule): string[] {
  const start = parseTime(s.start_time);
  const end = parseTime(s.end_time);
  const step = Math.max(5, s.slot_minutes ?? 30);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return [];
  const out: string[] = [];
  for (let t = start; t + step <= end; t += step) out.push(minutesToLabel(t));
  return out;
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

/** Slots for one day. Booked ones stay in the list; ones already gone by are marked past. */
export function slotsFor(date: string, schedule: DaySchedule, booked: Set<string>, now = clinicNow()): Slot[] {
  return generateSlots(schedule).map((slot) => {
    const past = date < now.date || (date === now.date && parseTime(slot) <= now.minutes);
    return { slot, available: !booked.has(slot), ...(past ? { past: true } : {}) };
  });
}
