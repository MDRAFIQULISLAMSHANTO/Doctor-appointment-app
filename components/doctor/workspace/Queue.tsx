"use client";
// Today's queue: date switch, four small numbers, a filter and the list.
// "Call next" opens the next waiting patient and marks them In room.
import { useMemo, useRef, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, PhoneCall } from "lucide-react";
import { Button, SegmentedControl, Skeleton, StatusBadge } from "@/components/ds";
import { cx } from "@/lib/cx";
import { statusOf } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { addDays, isoDate, STATUS_TYPE } from "@/lib/doctor/format";
import { ageSexLabel, digits, longDate, taka, time } from "@/lib/i18n";
import type { Visit } from "@/lib/doctor/types";
import { TodayMenu } from "./TodayMenu";

const ORDER: Record<string, number> = { "in-consultation": 0, "checked-in": 1, scheduled: 2, "checked-out": 3, "left-early": 4, "no-show": 5, cancelled: 6 };
export const isOpen = (v: Visit) => v.status === "scheduled" || v.status === "checked-in" || v.status === "in-consultation";

export function sortVisits(list: Visit[]) {
  return [...list].sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || Number(!!b.emergency) - Number(!!a.emergency) || (a.session ?? 1) - (b.session ?? 1) || (a.serial_number ?? 999) - (b.serial_number ?? 999) || a.created_at.localeCompare(b.created_at));
}

export function nextUp(list: Visit[]) {
  const s = sortVisits(list);
  return s.find((v) => v.status === "checked-in") ?? s.find((v) => v.status === "scheduled") ?? null;
}

export function Queue({
  date,
  onDate,
  visits,
  selectedId,
  onOpen,
  onCallNext,
  onCheckIn,
  onChanged,
}: {
  date: string;
  onDate: (d: string) => void;
  visits: Visit[] | null;
  selectedId: string | null;
  onOpen: (v: Visit) => void;
  onCallNext: () => void;
  onCheckIn: (v: Visit) => void;
  onChanged: () => void;
}) {
  const { t, lang } = useLang();
  const [filter, setFilter] = useState("open");
  const dateRef = useRef<HTMLInputElement>(null);
  const today = isoDate();

  const stats = useMemo(() => {
    const list = visits ?? [];
    return {
      waiting: list.filter((v) => v.status === "checked-in" || v.status === "in-consultation").length,
      booked: list.filter((v) => v.status === "scheduled").length,
      done: list.filter((v) => v.status === "checked-out").length,
      collected: list.reduce((s, v) => s + (v.paid_method ? v.paid_amount ?? 0 : 0), 0),
    };
  }, [visits]);

  const shown = useMemo(() => {
    const list = sortVisits(visits ?? []);
    if (filter === "open") return list.filter(isOpen);
    if (filter === "done") return list.filter((v) => !isOpen(v));
    return list;
  }, [visits, filter]);

  const next = visits ? nextUp(visits) : null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-4 pt-4">
        <Button size="xs" variant="ghost" iconOnly label={t("Previous day", "আগের দিন")} leftIcon={<ChevronLeft size={18} />} onClick={() => onDate(addDays(date, -1))} />
        <button
          type="button"
          onClick={() => dateRef.current?.showPicker?.()}
          className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-control px-2 py-1 text-label-2 font-semibold text-text-primary hover:bg-background-hover"
        >
          <CalendarDays size={16} className="text-icon-secondary" aria-hidden />
          {date === today ? t("Today", "আজ") : date === addDays(today, 1) ? t("Tomorrow", "আগামীকাল") : date === addDays(today, -1) ? t("Yesterday", "গতকাল") : longDate(lang, date)}
        </button>
        <input ref={dateRef} type="date" value={date} onChange={(e) => e.target.value && onDate(e.target.value)} className="sr-only" tabIndex={-1} aria-label="Pick a date" />
        <Button size="xs" variant="ghost" iconOnly label={t("Next day", "পরের দিন")} leftIcon={<ChevronRight size={18} />} onClick={() => onDate(addDays(date, 1))} />
        {date !== today && (
          <Button size="xs" variant="tertiary" onClick={() => onDate(today)}>{t("Today", "আজ")}</Button>
        )}
        {date === today && <TodayMenu onChanged={onChanged} />}
      </div>

      <dl className="mx-4 mt-3 grid grid-cols-4 divide-x divide-border-tertiary rounded-12 border border-border-tertiary bg-background-primary py-2 text-center">
        {[
          [t("Waiting", "অপেক্ষায়"), digits(lang, stats.waiting)],
          [t("Booked", "বুক করা"), digits(lang, stats.booked)],
          [t("Done", "দেখা শেষ"), digits(lang, stats.done)],
          [t("Collected", "ফি পাওয়া"), taka(lang, stats.collected)],
        ].map(([label, value]) => (
          <div key={label as string} className="px-1">
            <dd className="truncate text-label-1 font-semibold text-text-primary tabular-nums">{value}</dd>
            <dt className="text-tiny text-text-secondary">{label}</dt>
          </div>
        ))}
      </dl>

      <div className="mx-4 mt-3 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SegmentedControl
            label="Show"
            size="sm"
            fullWidth
            value={filter}
            onChange={setFilter}
            segments={[
              { value: "open", label: t("Queue", "তালিকা"), count: stats.waiting + stats.booked },
              { value: "done", label: t("Done", "শেষ") },
              { value: "all", label: t("All", "সব") },
            ]}
          />
        </div>
      </div>

      {date === today && next && (
        <div className="mx-4 mt-3">
          <Button fullWidth size="sm" leftIcon={<PhoneCall size={16} aria-hidden />} onClick={onCallNext}>
            {t("Call next", "পরের জনকে ডাকুন")}{next.serial_number ? ` · ${digits(lang, next.serial_number)}` : ""} {next.patient?.name ? `· ${next.patient.name.split(" ")[0]}` : ""}
          </Button>
        </div>
      )}

      <ul className="mt-3 flex-1 overflow-y-auto px-2 pb-4" aria-label="Visits">
        {visits === null &&
          Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className="flex items-center gap-3 px-2 py-3">
              <Skeleton className="size-9 rounded-control" />
              <div className="flex-1 space-y-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/3" /></div>
            </li>
          ))}
        {visits !== null && shown.length === 0 && (
          <li className="px-4 py-10 text-center text-body-2 text-text-secondary">
            {filter === "open" ? (visits.length ? t("Everyone has been seen.", "সবাইকে দেখা হয়েছে।") : t("No one booked yet. Add a walk-in with New visit.", "এখনও কেউ নেই। নতুন ভিজিট দিয়ে রোগী যোগ করুন।")) : t("Nothing here yet.", "এখানে কিছু নেই।")}
          </li>
        )}
        {shown.map((v) => {
          const selected = v.id === selectedId;
          return (
            <li key={v.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onOpen(v)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(v))}
                aria-current={selected ? "true" : undefined}
                className={cx(
                  "group flex cursor-pointer items-center gap-3 rounded-12 px-2 py-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-subtle",
                  selected ? "bg-background-selected" : "hover:bg-background-hover",
                  !isOpen(v) && !selected && "opacity-70",
                )}
              >
                <span
                  className={cx(
                    "grid size-9 shrink-0 place-items-center rounded-control text-label-3 font-semibold tabular-nums",
                    v.status === "in-consultation" ? "bg-brand-base text-text-on-brand" : "bg-background-tertiary text-text-secondary",
                  )}
                  aria-label={v.serial_number ? `Serial ${v.serial_number}` : undefined}
                >
                  {v.status === "checked-out" ? <Check size={16} aria-hidden /> : v.serial_number ? digits(lang, v.serial_number) : "–"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label-3 font-medium text-text-primary">{v.patient?.name ?? t("Patient", "রোগী")}{v.emergency && <span className="ml-1.5 text-label-4 text-status-error-dark">{t("Emergency", "জরুরি")}</span>}{"unsynced" in v && <span className="ml-1.5 text-label-4 text-text-tertiary">{t("Saved on device", "ডিভাইসে রাখা")}</span>}</span>
                  <span className="block truncate text-body-3 text-text-secondary">
                    {[time(lang, v.time_slot), v.video && t("video", "ভিডিও"), ageSexLabel(lang, v.patient?.age, v.patient?.gender), v.problem_text].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {v.status === "scheduled" && date === today ? (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCheckIn(v);
                    }}
                  >
                    {t("Arrived", "এসেছেন")}
                  </Button>
                ) : (
                  <StatusBadge type={STATUS_TYPE[v.status]} size="sm">{statusOf(lang, v.status).label}</StatusBadge>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
