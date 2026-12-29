// "Sunday to Wednesday: 5:00 PM to 9:00 PM" — days in a row with the same
// hours share one line, Saturday first as in Bangladesh.
import { dayName, timeRange, WEEK_KEYS, pick, type Lang } from "@/lib/i18n";
import { sessionsOf, type DaySchedule } from "./slots";

export type HoursLine = { days: string; times: string[]; keys: string[] };

export function hoursLines(lang: Lang, week: Record<string, DaySchedule>): HoursLine[] {
  const rows = WEEK_KEYS.map((k) => {
    const times = week[k] ? sessionsOf(week[k]).map((s) => timeRange(lang, s.start, s.end)) : [];
    return { k, times, key: times.join("|") };
  });
  const out: HoursLine[] = [];
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j + 1 < rows.length && rows[j + 1].key === rows[i].key) j++;
    const days = i === j ? dayName(lang, rows[i].k) : pick(lang, `${dayName(lang, rows[i].k)} to ${dayName(lang, rows[j].k)}`, `${dayName(lang, rows[i].k)} থেকে ${dayName(lang, rows[j].k)}`);
    out.push({ days, times: rows[i].times.length ? rows[i].times : [pick(lang, "Closed", "বন্ধ")], keys: rows.slice(i, j + 1).map((r) => r.k) });
    i = j + 1;
  }
  return out;
}
