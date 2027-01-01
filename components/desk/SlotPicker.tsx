"use client";
// A day and a free time in it, for the chamber (up to 90 days ahead).
import { useEffect, useState } from "react";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { longDate, time } from "@/lib/i18n";
import { addDays, isoDate } from "@/lib/doctor/format";
import { HttpError, load, useOffline } from "@/lib/offline/store";
import { sessionName } from "./shared";

type Slot = { slot: string; available: boolean; past?: boolean; session?: number };

export function SlotPicker({ date, onDate, value, onPick }: { date: string; onDate: (d: string) => void; value: string; onPick: (slot: string) => void }) {
  const { t, lang } = useLang();
  const [got, setGot] = useState<{ date: string; slots: Slot[] | null }>({ date: "", slots: null });
  const today = isoDate();
  const { online } = useOffline();

  useEffect(() => {
    let live = true;
    load<{ slots?: Slot[] }>(`/api/desk?slots=${date}`)
      // Without internet: the times as they were when this device last looked.
      .catch(async (e) => {
        if (!(e instanceof HttpError) || e.status) throw e;
        const { days } = await load<{ days: Record<string, Slot[]> }>("/api/desk?ahead=1");
        if (!days[date]) throw e;
        return { slots: days[date] };
      })
      .then((j) => live && setGot({ date, slots: j.slots ?? [] }))
      .catch(() => live && setGot({ date, slots: null }));
    return () => { live = false; };
  }, [date]);

  const loading = got.date !== date;
  const free = (got.slots ?? []).filter((s) => s.available && !s.past);
  const sessions = [...new Set(free.map((s) => s.session ?? 1))];
  const go = (d: string) => { onPick(""); onDate(d); };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 7].map((n) => {
          const d = addDays(today, n);
          return (
            <button key={n} type="button" aria-pressed={date === d} onClick={() => go(d)}
              className={cx("min-h-9 rounded-control border px-3 text-label-3", date === d ? "border-border-brand bg-brand-subtle text-text-brand" : "border-border-secondary text-text-secondary hover:bg-background-hover")}>
              {n === 1 ? t("Tomorrow", "আগামীকাল") : longDate(lang, d)}
            </button>
          );
        })}
      </div>
      <label className="flex flex-col gap-1.5 text-label-3 font-medium text-text-primary">
        {t("Day", "দিন")}
        <input type="date" value={date} min={today} max={addDays(today, 90)} onChange={(e) => e.target.value && go(e.target.value)}
          className="h-11 rounded-control border border-border-secondary bg-background-primary px-4 text-body-1 font-regular outline-none focus:border-border-brand focus:shadow-focus-brand" />
      </label>
      <div aria-live="polite" className="min-h-24">
        {loading ? (
          <p className="text-body-2 text-text-secondary">{t("Looking for free times…", "খালি সময় দেখা হচ্ছে…")}</p>
        ) : got.slots === null ? (
          <p className="text-body-2 text-status-error-base">{t("Couldn't load the times. Choose the day again.", "সময় আনা যায়নি। দিনটি আবার বেছে নিন।")}{!online && t(" Without internet, only the next two weeks show.", " ইন্টারনেট ছাড়া শুধু আগামী দুই সপ্তাহ দেখা যায়।")}</p>
        ) : free.length === 0 ? (
          <p className="text-body-2 text-text-secondary">{t("No free time that day. Choose another day.", "সেদিন কোনো সময় খালি নেই। অন্য দিন বেছে নিন।")}</p>
        ) : (
          sessions.map((n) => (
            <div key={n} className="mb-3">
              {sessions.length > 1 && <p className="mb-1.5 text-label-4 text-text-tertiary">{sessionName(lang, n)}</p>}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {free.filter((s) => (s.session ?? 1) === n).map((s) => (
                  <button key={s.slot} type="button" aria-pressed={value === s.slot} onClick={() => onPick(s.slot)}
                    className={cx("min-h-11 rounded-control border px-1 text-label-3 tabular-nums", value === s.slot ? "border-border-brand bg-brand-subtle text-text-brand" : "border-border-secondary text-text-primary hover:bg-background-hover")}>
                    {time(lang, s.slot)}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
