"use client";
// Pieces shared by booking (Patient 4.2) and moving a booking (5.1): the
// three-step marker, the 30-day calendar and the times of one day.
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { digits, monthName, time, timeRange, WEEK_KEYS, dayName } from "@/lib/i18n";
import type { DayAvailability, Slot } from "@/lib/booking/slots";

export type DaySession = { n: 1 | 2; start: string; end: string; next_serial: number };
export type DayData = { slots: Slot[]; sessions: DaySession[]; closed?: boolean };

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekdayOf = (iso: string) => WEEKDAY[new Date(iso + "T00:00:00Z").getUTCDay()];

/** "Step 1 of 3" and three numbered circles. */
export function Stepper({ step, of = 3 }: { step: number; of?: number }) {
  const { t, lang } = useLang();
  return (
    <div className="flex items-center gap-3">
      <ol className="flex items-center" aria-hidden>
        {Array.from({ length: of }, (_, i) => i + 1).map((n) => (
          <li key={n} className="flex items-center">
            {n > 1 && <span className={cx("h-0.5 w-6", n <= step ? "bg-brand-base" : "bg-border-tertiary")} />}
            <span
              className={cx(
                "grid size-8 place-items-center rounded-full text-label-3 font-semibold",
                n < step && "bg-brand-base text-text-inverted",
                n === step && "bg-brand-base text-text-inverted shadow-[0_0_0_2px_white,0_0_0_4px_rgba(30,111,217,0.24)]",
                n > step && "border border-border-tertiary bg-background-primary text-text-secondary",
              )}
            >
              {n < step ? <Check size={16} /> : digits(lang, n)}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-body-2 text-text-secondary">{t(`Step ${step} of ${of}`, `ধাপ ${digits(lang, step)} / ${digits(lang, of)}`)}</p>
    </div>
  );
}

/** The next 30 days, Saturday first. Closed and full days can't be chosen. */
export function DayPicker({ days, today, selected, onSelect }: { days: DayAvailability[]; today: string; selected: string | null; onSelect: (date: string) => void }) {
  const { t, lang } = useLang();
  if (!days.length) return null;
  const offset = WEEK_KEYS.indexOf(weekdayOf(days[0].date) as (typeof WEEK_KEYS)[number]);
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))];
  const label = months.length > 1
    ? t(`${monthName(lang, months[0] + "-01")} to ${monthName(lang, months.at(-1)! + "-01")}`, `${monthName(lang, months[0] + "-01")} থেকে ${monthName(lang, months.at(-1)! + "-01")}`)
    : monthName(lang, months[0] + "-01");
  return (
    <div>
      <p className="text-label-3 font-medium text-text-primary">{label}</p>
      <div className="mt-3 grid grid-cols-7 gap-1.5 md:gap-2" role="grid" aria-label={label}>
        {WEEK_KEYS.map((k) => (
          <span key={k} className="pb-1 text-center text-body-3 text-text-secondary" aria-hidden>{dayName(lang, k, true)}</span>
        ))}
        {Array.from({ length: offset }, (_, i) => <span key={`pad-${i}`} />)}
        {days.map((d) => {
          const can = d.open && d.free > 0;
          const isSel = d.date === selected;
          const sub = !d.open ? t("Closed", "বন্ধ") : d.free === 0 ? t("Full", "পূর্ণ") : d.date === today ? t("Today", "আজ") : "";
          return (
            <button
              key={d.date}
              type="button"
              disabled={!can}
              onClick={() => onSelect(d.date)}
              aria-pressed={isSel}
              aria-label={`${d.date}${sub ? `, ${sub}` : ""}`}
              className={cx(
                "flex h-[52px] flex-col items-center justify-center rounded-12 border text-label-3 font-medium transition-colors",
                isSel && "border-brand-base bg-brand-subtle text-text-brand",
                !isSel && can && "border-border-tertiary bg-background-primary text-text-primary hover:border-border-secondary",
                !can && "cursor-not-allowed border-transparent bg-transparent text-[#6b6b6b]",
              )}
            >
              <span>{digits(lang, Number(d.date.slice(8)))}</span>
              {sub && <span className="text-[10px] font-normal leading-3">{sub}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Loads one day's times. `version` forces a reload (after a time is taken). */
export function useDaySlots(doctorId: string, date: string | null, version = 0) {
  const [state, setState] = useState<{ date: string | null; data: DayData | null; error: boolean }>({ date: null, data: null, error: false });
  useEffect(() => {
    if (!date) return;
    let live = true;
    fetch(`/api/slots?doctor_id=${encodeURIComponent(doctorId)}&date=${date}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: DayData) => { if (live) setState({ date, data: { slots: data.slots ?? [], sessions: data.sessions ?? [], closed: data.closed }, error: false }); })
      .catch(() => { if (live) setState({ date, data: null, error: true }); });
    return () => { live = false; };
  }, [doctorId, date, version]);
  const loading = !!date && state.date !== date;
  return { data: state.date === date ? state.data : null, error: state.date === date && state.error, loading };
}

export const freeSlots = (d: DayData | null) => (d?.slots ?? []).filter((s) => s.available && !s.past);

/** One day's times, by session. Taken times stay, crossed out; gone-by times are left out. */
export function TimeGrid({ data, selected, onSelect }: { data: DayData; selected: string | null; onSelect: (slot: string, session: number) => void }) {
  const { lang } = useLang();
  const sessions = data.sessions.length ? data.sessions : [{ n: 1 as const, start: "", end: "", next_serial: 1 }];
  return (
    <div className="flex flex-col gap-5">
      {sessions.map((s) => {
        const slots = data.slots.filter((x) => !x.past && (x.session ?? 1) === s.n);
        if (!slots.length) return null;
        return (
          <div key={s.n}>
            {s.start && <p className="text-body-2 text-text-secondary">{timeRange(lang, s.start, s.end)}</p>}
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((x) => {
                const isSel = x.slot === selected;
                return (
                  <button
                    key={x.slot}
                    type="button"
                    disabled={!x.available}
                    aria-pressed={isSel}
                    onClick={() => onSelect(x.slot, x.session ?? 1)}
                    className={cx(
                      "h-11 rounded-12 border px-1 text-label-3 font-medium transition-colors",
                      isSel && "border-brand-base bg-brand-base text-text-inverted",
                      !isSel && x.available && "border-border-secondary bg-background-primary text-text-primary hover:border-brand-base",
                      !x.available && "cursor-not-allowed border-transparent bg-background-secondary text-[#6b6b6b] line-through",
                    )}
                  >
                    {time(lang, x.slot)}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The closest day after `from` (or any day) that still has a free time. */
export function closestFree(days: DayAvailability[], except: string | null) {
  return days.find((d) => d.open && d.free > 0 && d.date !== except) ?? null;
}
