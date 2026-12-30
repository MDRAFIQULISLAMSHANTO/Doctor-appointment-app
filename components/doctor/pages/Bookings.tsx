"use client";
// Upcoming bookings, grouped by day. Open one to consult, move it to another
// slot, or cancel it, without leaving the list.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, X } from "lucide-react";
import { Badge, Button, EmptyState, PageHeader, SegmentedControl, SkeletonPattern, StatusBadge } from "@/components/ds";
import { AddPatient } from "@/components/desk/AddPatient";
import { ChangeBooking } from "@/components/desk/ChangeBooking";
import { statusOf } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { reasonText } from "@/lib/booking/reasons";
import { cx } from "@/lib/cx";
import { addDays, isoDate, phoneLabel, STATUS_TYPE } from "@/lib/doctor/format";
import { ageSexLabel, digits, relativeDay, time } from "@/lib/i18n";
import type { Visit } from "@/lib/doctor/types";
import { useDoctor } from "../DoctorContext";

const RANGES = [
  { value: "today", label: "Today", bn: "আজ", days: 0, back: 0 },
  { value: "tomorrow", label: "Tomorrow", bn: "আগামীকাল", days: 1, back: -1 },
  { value: "week", label: "Next 7 days", bn: "আগামী ৭ দিন", days: 7, back: 0 },
  { value: "month", label: "Next 30 days", bn: "আগামী ৩০ দিন", days: 30, back: 0 },
  { value: "past", label: "Past 30 days", bn: "গত ৩০ দিন", days: -1, back: -30 },
];

function rangeOf(value: string) {
  const today = isoDate();
  const r = RANGES.find((x) => x.value === value) ?? RANGES[2];
  if (value === "tomorrow") return { from: addDays(today, 1), to: addDays(today, 1) };
  if (value === "past") return { from: addDays(today, -30), to: addDays(today, -1) };
  return { from: today, to: addDays(today, r.days) };
}

export function Bookings() {
  const { t, lang } = useLang();
  const { doctor } = useDoctor();
  const [range, setRange] = useState("week");
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [q, setQ] = useState("");
  const [tick, setTick] = useState(0);
  const [changing, setChanging] = useState<Visit | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const { from, to } = rangeOf(range);
    let live = true;
    fetch(`/api/doctor/visits?from=${from}&to=${to}`)
      .then((r) => (r.ok ? r.json() : { visits: [] }))
      .then((j) => live && setVisits(j.visits ?? []))
      .catch(() => live && setVisits([]));
    return () => {
      live = false;
    };
  }, [range, tick]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = (visits ?? []).filter((v) => {
      if (range !== "past" && v.status === "cancelled" && !v.needs_new_day) return false;
      if (!term) return true;
      const p = v.patient;
      return [p?.name, p?.phone, p?.patient_code, v.problem_text].some((x) => x?.toLowerCase().includes(term));
    });
    const map = new Map<string, Visit[]>();
    for (const v of list) map.set(v.date, [...(map.get(v.date) ?? []), v]);
    const days = [...map.entries()].sort(([a], [b]) => (range === "past" ? b.localeCompare(a) : a.localeCompare(b)));
    return days;
  }, [visits, q, range]);

  const total = groups.reduce((s, [, l]) => s + l.length, 0);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 md:px-8 md:py-8">
      <PageHeader title={t("Bookings", "বুকিং")} description={t("Everyone booked, plus walk-ins. Open a booking to write the prescription.", "সব বুকিং ও সরাসরি আসা রোগী। প্রেসক্রিপশন লিখতে একটি খুলুন।")} actions={<Button size="sm" leftIcon={<Plus size={18} aria-hidden />} onClick={() => setAdding(true)}>{t("Book for a caller", "ফোনে বুকিং নিন")}</Button>} hideTitleOnMobile={false} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="overflow-x-auto">
          <SegmentedControl label={t("Period", "সময়")} size="sm" value={range} onChange={(v) => { setVisits(null); setRange(v); }} segments={RANGES.map((r) => ({ value: r.value, label: t(r.label, r.bn) }))} />
        </div>
        <label className="flex h-10 min-w-0 items-center gap-2 rounded-control md:flex-1 border border-border-secondary bg-background-primary px-3 focus-within:border-border-brand focus-within:shadow-focus-brand md:max-w-xs md:ml-auto">
          <Search size={16} className="text-icon-secondary" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Filter by name, phone or ID", "নাম, ফোন বা আইডি দিয়ে খুঁজুন")} className="min-w-0 flex-1 bg-transparent text-body-2 outline-none placeholder:text-text-tertiary focus-visible:shadow-none" aria-label={t("Filter bookings", "বুকিং খুঁজুন")} />
          {q && <button type="button" onClick={() => setQ("")} aria-label={t("Clear", "মুছুন")} className="text-icon-secondary"><X size={16} aria-hidden /></button>}
        </label>
      </div>

      {visits === null ? (
        <SkeletonPattern type="table-row" count={6} />
      ) : total === 0 ? (
        <EmptyState type="no-data" title={q ? t("No match", "পাওয়া যায়নি") : t("No bookings in this period", "এই সময়ে কোনো বুকিং নেই")} description={q ? t("Try another name, phone or Patient ID.", "অন্য নাম, ফোন বা আইডি দিয়ে দেখুন।") : t("Share your booking page so patients can book a slot.", "বুকিং পেজের লিংক দিন, রোগীরা সময় বুক করতে পারবেন।")} />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([date, list]) => (
            <section key={date} className="overflow-hidden rounded-card border border-border-tertiary bg-background-primary">
              <header className="flex items-center justify-between border-b border-border-tertiary bg-background-secondary px-4 py-2.5">
                <h2 className="text-label-2 font-semibold text-text-primary">{relativeDay(lang, date, isoDate())}</h2>
                <span className="text-body-3 text-text-secondary">{t(`${list.length} booking${list.length > 1 ? "s" : ""}`, `${digits(lang, list.length)}টি বুকিং`)}</span>
              </header>
              <ul>
                {list.map((v) => {
                  const live = v.status === "scheduled" || v.status === "checked-in";
                  const owed = v.needs_new_day || v.status === "no-show" || v.status === "left-early";
                  return (
                    <li key={v.id} className="flex flex-wrap items-center gap-3 border-b border-border-tertiary px-4 py-3 last:border-b-0">
                      <span className="w-[76px] shrink-0 whitespace-nowrap text-label-3 font-medium tabular-nums text-text-primary">{time(lang, v.time_slot)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-label-3 font-medium text-text-primary">
                          {v.patient?.name ?? t("Patient", "রোগী")}
                          {v.patient?.patient_code && <span className="ml-2 font-mono text-label-4 font-normal text-text-tertiary">{v.patient.patient_code}</span>}
                        </p>
                        <p className="truncate text-body-3 text-text-secondary">{[phoneLabel(v.patient?.phone), ageSexLabel(lang, v.patient?.age, v.patient?.gender), v.status === "cancelled" ? reasonText(lang, v.cancel_reason, true) : v.problem_text].filter(Boolean).join(" · ")}</p>
                      </div>
                      {v.needs_new_day && <Badge color="orange" size="sm">{t("Needs a new day", "নতুন দিন লাগবে")}</Badge>}
                      <StatusBadge type={STATUS_TYPE[v.status]} size="sm">{statusOf(lang, v.status).label}</StatusBadge>
                      <div className="ml-auto flex items-center gap-1.5">
                        {live && <Button size="xs" variant="ghost" onClick={() => setChanging(v)}>{t("Move or cancel", "সরান বা বাতিল")}</Button>}
                        {owed && <Button size="xs" variant="ghost" onClick={() => setChanging(v)}>{t("Give a new day", "নতুন দিন দিন")}</Button>}
                        <Link href={`/doctor?visit=${v.id}`} className={cx("btn btn-xs", v.has_rx ? "btn-secondary" : "btn-primary")}>
                          {v.has_rx ? t("View Rx", "প্রেসক্রিপশন") : t("Open", "খুলুন")}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {changing && (
        <ChangeBooking
          visit={{ id: changing.id, name: changing.patient?.name ?? t("Patient", "রোগী"), date: changing.date, time: changing.time_slot }}
          start={changing.status === "scheduled" || changing.status === "checked-in" ? "ask" : "move"}
          canMove={changing.status !== "checked-in"}
          onClose={() => setChanging(null)}
          onDone={() => { setChanging(null); setTick((x) => x + 1); }}
        />
      )}
      {adding && <AddPatient mode="book" fees={doctor.fees} onClose={() => setAdding(false)} onDone={() => { setAdding(false); setTick((x) => x + 1); }} />}
    </div>
  );
}
