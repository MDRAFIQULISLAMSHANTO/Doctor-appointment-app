"use client";
// Upcoming bookings, grouped by day. Open one to consult, move it to another
// slot, or cancel it, without leaving the list.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, Search, X } from "lucide-react";
import { Button, EmptyState, FeaturedIcon, Modal, PageHeader, SegmentedControl, SkeletonPattern, StatusBadge, useToast } from "@/components/ds";
import { cx } from "@/lib/cx";
import { addDays, ageSex, dayLabel, fullDate, isoDate, phoneLabel, STATUS_TYPE } from "@/lib/doctor/format";
import { STATUS_LABEL, type Visit } from "@/lib/doctor/types";
import { useDoctor } from "../DoctorContext";

const RANGES = [
  { value: "today", label: "Today", days: 0, back: 0 },
  { value: "tomorrow", label: "Tomorrow", days: 1, back: -1 },
  { value: "week", label: "Next 7 days", days: 7, back: 0 },
  { value: "month", label: "Next 30 days", days: 30, back: 0 },
  { value: "past", label: "Past 30 days", days: -1, back: -30 },
];

function rangeOf(value: string) {
  const today = isoDate();
  const r = RANGES.find((x) => x.value === value) ?? RANGES[2];
  if (value === "tomorrow") return { from: addDays(today, 1), to: addDays(today, 1) };
  if (value === "past") return { from: addDays(today, -30), to: addDays(today, -1) };
  return { from: today, to: addDays(today, r.days) };
}

export function Bookings() {
  const { show } = useToast();
  const [range, setRange] = useState("week");
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [q, setQ] = useState("");
  const [tick, setTick] = useState(0);
  const [moving, setMoving] = useState<Visit | null>(null);
  const [cancelling, setCancelling] = useState<Visit | null>(null);
  const [busy, setBusy] = useState(false);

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
      if (range !== "past" && (v.status === "cancelled")) return false;
      if (!term) return true;
      const p = v.patient;
      return [p?.name, p?.phone, p?.patient_code, v.problem_text].some((x) => x?.toLowerCase().includes(term));
    });
    const map = new Map<string, Visit[]>();
    for (const v of list) map.set(v.date, [...(map.get(v.date) ?? []), v]);
    const days = [...map.entries()].sort(([a], [b]) => (range === "past" ? b.localeCompare(a) : a.localeCompare(b)));
    return days;
  }, [visits, q, range]);

  async function cancel(v: Visit) {
    setBusy(true);
    const res = await fetch(`/api/doctor/visits/${v.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "cancelled" }) });
    setBusy(false);
    setCancelling(null);
    if (!res.ok) return show({ status: "error", title: "Couldn't cancel", description: (await res.json().catch(() => ({}))).error });
    show({ status: "success", title: "Booking cancelled", description: "The slot is free again on your booking page." });
    setTick((t) => t + 1);
  }

  const total = groups.reduce((s, [, l]) => s + l.length, 0);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 md:px-8 md:py-8">
      <PageHeader title="Bookings" description="Everyone booked through your page, plus walk-ins. Open a booking to write the prescription." hideTitleOnMobile={false} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="overflow-x-auto">
          <SegmentedControl label="Period" size="sm" value={range} onChange={(v) => { setVisits(null); setRange(v); }} segments={RANGES.map((r) => ({ value: r.value, label: r.label }))} />
        </div>
        <label className="flex h-10 min-w-0 items-center gap-2 rounded-control md:flex-1 border border-border-secondary bg-background-primary px-3 focus-within:border-border-brand focus-within:shadow-focus-brand md:max-w-xs md:ml-auto">
          <Search size={16} className="text-icon-secondary" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name, phone or ID" className="min-w-0 flex-1 bg-transparent text-body-2 outline-none placeholder:text-text-tertiary focus-visible:shadow-none" aria-label="Filter bookings" />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Clear filter" className="text-icon-secondary"><X size={16} aria-hidden /></button>}
        </label>
      </div>

      {visits === null ? (
        <SkeletonPattern type="table-row" count={6} />
      ) : total === 0 ? (
        <EmptyState type="no-data" title={q ? "No match" : "No bookings in this period"} description={q ? "Try another name, phone or Patient ID." : "Share your booking page so patients can book a slot."} />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([date, list]) => (
            <section key={date} className="overflow-hidden rounded-card border border-border-tertiary bg-background-primary">
              <header className="flex items-center justify-between border-b border-border-tertiary bg-background-secondary px-4 py-2.5">
                <h2 className="text-label-2 font-semibold text-text-primary">{dayLabel(date)} <span className="font-normal text-text-secondary">· {fullDate(date)}</span></h2>
                <span className="text-body-3 text-text-secondary">{list.length} booking{list.length > 1 ? "s" : ""}</span>
              </header>
              <ul>
                {list.map((v) => {
                  const live = v.status === "scheduled" || v.status === "checked-in" || v.status === "in-consultation";
                  return (
                    <li key={v.id} className="flex flex-wrap items-center gap-3 border-b border-border-tertiary px-4 py-3 last:border-b-0">
                      <span className="w-[76px] shrink-0 whitespace-nowrap text-label-3 font-medium tabular-nums text-text-primary">{v.time_slot}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-label-3 font-medium text-text-primary">
                          {v.patient?.name ?? "Patient"}
                          {v.patient?.patient_code && <span className="ml-2 font-mono text-label-4 font-normal text-text-tertiary">{v.patient.patient_code}</span>}
                        </p>
                        <p className="truncate text-body-3 text-text-secondary">{[phoneLabel(v.patient?.phone), ageSex(v.patient), v.problem_text].filter(Boolean).join(" · ")}</p>
                      </div>
                      <StatusBadge type={STATUS_TYPE[v.status]} size="sm">{STATUS_LABEL[v.status]}</StatusBadge>
                      <div className="ml-auto flex items-center gap-1.5">
                        {live && <Button size="xs" variant="ghost" onClick={() => setMoving(v)}>Move</Button>}
                        {live && <Button size="xs" variant="ghost" onClick={() => setCancelling(v)}>Cancel</Button>}
                        <Link href={`/doctor?visit=${v.id}`} className={cx("btn btn-xs", v.has_rx ? "btn-secondary" : "btn-primary")}>
                          {v.has_rx ? "View Rx" : "Open"}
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

      {moving && <MoveVisit visit={moving} onClose={() => setMoving(null)} onMoved={() => { setMoving(null); setTick((t) => t + 1); }} />}
      <Modal
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        type="destructive"
        title="Cancel this booking?"
        description={cancelling ? `${cancelling.patient?.name ?? "Patient"} · ${dayLabel(cancelling.date)} at ${cancelling.time_slot}. The slot opens up for others.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelling(null)}>Keep booking</Button>
            <Button variant="destructive" loading={busy} onClick={() => cancelling && cancel(cancelling)}>Cancel booking</Button>
          </>
        }
      />
    </div>
  );
}

function MoveVisit({ visit, onClose, onMoved }: { visit: Visit; onClose: () => void; onMoved: () => void }) {
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [date, setDate] = useState(visit.date < isoDate() ? isoDate() : visit.date);
  const [slots, setSlots] = useState<{ slot: string; available: boolean }[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [pick, setPick] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/slots?doctor_id=${doctor.id}&date=${date}`)
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        setSlots(j.slots ?? []);
        setClosed(!!j.closed);
      })
      .catch(() => live && setSlots([]));
    return () => {
      live = false;
    };
  }, [date, doctor.id]);

  async function save() {
    if (!pick) return;
    setSaving(true);
    const res = await fetch(`/api/doctor/visits/${visit.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, time_slot: pick }) });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return show({ status: "error", title: "Couldn't move", description: j.error });
    show({ status: "success", title: "Booking moved", description: `${dayLabel(date)} at ${pick}` });
    onMoved();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Move booking"
      description={`${visit.patient?.name ?? "Patient"} · now ${dayLabel(visit.date)} at ${visit.time_slot}`}
      icon={<FeaturedIcon icon={<CalendarClock aria-hidden />} color="brand" />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!pick} loading={saving}>Move</Button>
        </>
      }
    >
      <div className="mt-2 flex flex-col gap-3">
        <input
          type="date"
          value={date}
          min={isoDate()}
          onChange={(e) => {
            if (!e.target.value) return;
            setSlots(null);
            setPick("");
            setDate(e.target.value);
          }}
          className="h-11 rounded-control border border-border-secondary px-4 text-body-1 outline-none focus:border-border-brand focus:shadow-focus-brand"
          aria-label="New date"
        />
        {slots === null ? (
          <p className="text-body-2 text-text-secondary">Loading times…</p>
        ) : closed || slots.length === 0 ? (
          <p className="text-body-2 text-text-secondary">You&apos;re closed on this day. Pick another date.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((s) => (
              <button
                key={s.slot}
                type="button"
                disabled={!s.available && !(date === visit.date && s.slot === visit.time_slot)}
                onClick={() => setPick(s.slot)}
                aria-pressed={pick === s.slot}
                className={cx(
                  "h-10 rounded-control border text-label-3 tabular-nums transition-colors",
                  pick === s.slot ? "border-border-brand bg-brand-subtle text-text-brand" : "border-border-secondary text-text-primary hover:bg-background-hover",
                  "disabled:cursor-not-allowed disabled:border-border-disabled disabled:text-text-disabled disabled:line-through",
                )}
              >
                {s.slot}
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
