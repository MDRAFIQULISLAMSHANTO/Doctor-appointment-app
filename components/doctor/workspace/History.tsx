"use client";
// Previous prescriptions beside the writer. Any medicine adds with one tap;
// "Repeat" copies all of them; "Use all" copies the whole prescription.
import { useState } from "react";
import { ChevronDown, Copy, History as HistoryIcon, Plus, Printer, Repeat } from "lucide-react";
import { Button, Skeleton } from "@/components/ds";
import { cx } from "@/lib/cx";
import { fullDate } from "@/lib/doctor/format";
import type { Medicine, Prescription, Visit } from "@/lib/doctor/types";

export function History({
  prescriptions,
  visits,
  loading,
  currentVisitId,
  onAddMed,
  onRepeat,
  onUseAll,
  onPrint,
}: {
  prescriptions: Prescription[];
  visits: Visit[];
  loading: boolean;
  currentVisitId: string | null;
  onAddMed: (m: Medicine) => void;
  onRepeat: (meds: Medicine[]) => void;
  onUseAll: (rx: Prescription) => void;
  onPrint: (rx: Prescription) => void;
}) {
  const past = prescriptions.filter((r) => r.appointment_id !== currentVisitId);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const seen = visits.filter((v) => v.status === "checked-out").length;
  const first = visits.length ? visits[visits.length - 1].date : null;

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-border-tertiary px-4 py-3">
        <HistoryIcon size={16} className="text-icon-secondary" aria-hidden />
        <h2 className="text-label-2 font-semibold text-text-primary">History</h2>
        {!loading && (
          <span className="ml-auto text-body-3 text-text-secondary">
            {seen ? `${seen} visit${seen > 1 ? "s" : ""}` : "New patient"}
            {first && seen > 0 ? ` · since ${fullDate(first)}` : ""}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 p-3">
        {loading && [0, 1].map((i) => (
          <div key={i} className="space-y-2 rounded-12 border border-border-tertiary p-3">
            <Skeleton className="w-1/3" /><Skeleton /><Skeleton className="w-2/3" />
          </div>
        ))}
        {!loading && past.length === 0 && (
          <p className="px-2 py-6 text-center text-body-2 text-text-secondary">No earlier prescriptions. Everything you write today shows here next time.</p>
        )}
        {!loading &&
          past.map((rx, idx) => {
            const open = expanded[rx.id] ?? idx < 2;
            return (
              <article key={rx.id} className="rounded-12 border border-border-tertiary bg-background-primary">
                <button
                  type="button"
                  onClick={() => setExpanded((e) => ({ ...e, [rx.id]: !open }))}
                  className="flex w-full items-start gap-2 px-3 pt-3 text-left"
                  aria-expanded={open}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-label-4 text-text-secondary">{fullDate(rx.created_at)}</span>
                    <span className="block text-label-3 font-semibold text-text-primary">{rx.diagnosis || rx.complaints || "Prescription"}</span>
                  </span>
                  <ChevronDown size={16} className={cx("mt-1 shrink-0 text-icon-tertiary transition-transform", open && "rotate-180")} aria-hidden />
                </button>
                {!open && <p className="px-3 pb-3 text-body-3 text-text-secondary">{rx.medicines.length} medicine{rx.medicines.length === 1 ? "" : "s"}</p>}
                {open && (
                  <div className="px-3 pb-3">
                    {rx.complaints && rx.diagnosis && <p className="mt-1 text-body-3 text-text-secondary">{rx.complaints}</p>}
                    {rx.vitals && Object.keys(rx.vitals).length > 0 && (
                      <p className="mt-1 text-body-3 text-text-secondary">
                        {Object.entries(rx.vitals).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(" · ")}
                      </p>
                    )}
                    {rx.medicines.length > 0 && (
                      <ul className="mt-2 flex flex-col">
                        {rx.medicines.map((m, i) => (
                          <li key={i} className="group flex items-center gap-2 border-t border-border-tertiary py-1.5 first:border-t-0">
                            <span className="min-w-0 flex-1">
                              <span className="text-label-4 font-medium text-text-primary">{m.name}</span>
                              {m.dosage && <span className="text-body-3 text-text-secondary"> {m.dosage}</span>}
                              <span className="block truncate text-body-3 text-text-tertiary">{[m.frequency, m.duration, m.instructions].filter(Boolean).join(" · ")}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onAddMed(m)}
                              className="grid size-8 shrink-0 place-items-center rounded-control text-icon-secondary hover:bg-brand-subtle hover:text-text-brand"
                              aria-label={`Add ${m.name} to today's prescription`}
                              title="Add to today"
                            >
                              <Plus size={16} aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {rx.advice && <p className="mt-2 whitespace-pre-line text-body-3 text-text-secondary"><b className="font-medium text-text-primary">Advice:</b> {rx.advice}</p>}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {rx.medicines.length > 0 && (
                        <Button size="xs" variant="secondary" leftIcon={<Repeat size={14} aria-hidden />} onClick={() => onRepeat(rx.medicines)}>Repeat medicines</Button>
                      )}
                      <Button size="xs" variant="ghost" leftIcon={<Copy size={14} aria-hidden />} onClick={() => onUseAll(rx)}>Use all</Button>
                      <Button size="xs" variant="ghost" iconOnly label="Print this prescription" leftIcon={<Printer size={14} />} onClick={() => onPrint(rx)} />
                    </div>
                  </div>
                )}
              </article>
            );
          })}
      </div>
    </div>
  );
}
