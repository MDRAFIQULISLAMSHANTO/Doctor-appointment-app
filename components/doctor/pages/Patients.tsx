"use client";
// Everyone this doctor has seen. One click opens the patient in the
// workspace with their history and a fresh prescription.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { EmptyState, PageHeader, SegmentedControl, SkeletonPattern } from "@/components/ds";
import { addDays, ageSex, fullDate, initials, isoDate, phoneLabel } from "@/lib/doctor/format";
import type { Patient } from "@/lib/doctor/types";

type Row = Patient & { first_visit: string | null; visits: number; last_visit: string | null };

export function Patients() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState("recent");

  // Ask the server a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let live = true;
    fetch(`/api/doctor/patients${term.length >= 2 ? `?q=${encodeURIComponent(term)}` : ""}`)
      .then((r) => (r.ok ? r.json() : { patients: [] }))
      .then((j) => live && setRows(j.patients ?? []))
      .catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, [term]);

  const shown = useMemo(() => {
    const list = [...(rows ?? [])];
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "visits") list.sort((a, b) => b.visits - a.visits);
    if (sort === "due") {
      const since = addDays(isoDate(), -90);
      return list.filter((p) => p.last_visit && p.last_visit < since).sort((a, b) => (a.last_visit ?? "").localeCompare(b.last_visit ?? ""));
    }
    return list;
  }, [rows, sort]);

  const total = rows?.length ?? 0;
  const monthStart = isoDate().slice(0, 8) + "01";
  const newThisMonth = (rows ?? []).filter((p) => p.first_visit && p.first_visit >= monthStart).length;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 md:px-8 md:py-8">
      <PageHeader
        title="Patients"
        description={rows ? `${total}${total >= 300 ? "+" : ""} patients · ${newThisMonth} new this month` : "Everyone you have seen."}
        hideTitleOnMobile={false}
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <label className="flex h-10 min-w-0 items-center gap-2 rounded-control md:flex-1 border border-border-secondary bg-background-primary px-3 focus-within:border-border-brand focus-within:shadow-focus-brand md:max-w-md">
          <Search size={16} className="text-icon-secondary" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or Patient ID" className="min-w-0 flex-1 bg-transparent text-body-2 outline-none placeholder:text-text-tertiary focus-visible:shadow-none" aria-label="Search patients" />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="text-icon-secondary">
              <X size={16} aria-hidden />
            </button>
          )}
        </label>
        <div className="overflow-x-auto md:ml-auto">
          <SegmentedControl
            label="Sort"
            size="sm"
            value={sort}
            onChange={setSort}
            segments={[
              { value: "recent", label: "Recent" },
              { value: "visits", label: "Most visits" },
              { value: "name", label: "A–Z" },
              { value: "due", label: "Not seen 90+ days" },
            ]}
          />
        </div>
      </div>

      {rows === null ? (
        <SkeletonPattern type="list-item" count={8} />
      ) : shown.length === 0 ? (
        <EmptyState
          type="no-data"
          title={term ? "No patient found" : sort === "due" ? "Everyone has been seen recently" : "No patients yet"}
          description={term ? "Try the phone number or Patient ID." : "Patients appear here after their first visit."}
        />
      ) : (
        <div className="overflow-hidden rounded-card border border-border-tertiary bg-background-primary">
          <div className="hidden grid-cols-[minmax(0,2fr)_110px_140px_70px_110px] gap-3 border-b border-border-tertiary bg-background-secondary px-4 py-2 text-tiny font-semibold uppercase tracking-wide text-text-tertiary md:grid">
            <span>Patient</span>
            <span>Patient ID</span>
            <span>Phone</span>
            <span className="text-right">Visits</span>
            <span className="text-right">Last visit</span>
          </div>
          <ul>
            {shown.map((p) => (
              <li key={p.id} className="border-b border-border-tertiary last:border-b-0">
                <Link
                  href={`/doctor?patient=${p.id}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-background-hover md:grid-cols-[minmax(0,2fr)_110px_140px_70px_110px]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-control bg-brand-subtle text-label-4 font-semibold text-text-brand" aria-hidden>
                      {initials(p.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-label-3 font-medium text-text-primary">{p.name}</span>
                      <span className="block truncate text-body-3 text-text-secondary">
                        {[ageSex(p), p.allergies && `Allergy: ${p.allergies}`].filter(Boolean).join(" · ") || "—"}
                        <span className="md:hidden"> · {phoneLabel(p.phone)}</span>
                      </span>
                    </span>
                  </span>
                  <span className="hidden font-mono text-label-4 text-text-secondary md:block">{p.patient_code ?? "—"}</span>
                  <span className="hidden text-body-2 text-text-secondary md:block">{phoneLabel(p.phone)}</span>
                  <span className="hidden text-right text-body-2 tabular-nums text-text-primary md:block">{p.visits}</span>
                  <span className="text-right text-body-3 text-text-secondary md:text-body-2">{p.last_visit ? fullDate(p.last_visit) : "New"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
