"use client";
// Everyone this doctor has seen. One click opens the patient in the
// workspace with their history and a fresh prescription.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { EmptyState, PageHeader, SegmentedControl, SkeletonPattern } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { ageSexLabel, dateOnly, digits } from "@/lib/i18n";
import { addDays, initials, isoDate, phoneLabel } from "@/lib/doctor/format";
import type { Patient } from "@/lib/doctor/types";

type Row = Patient & { first_visit: string | null; visits: number; missed: number; last_visit: string | null };

export function Patients() {
  const { t, lang } = useLang();
  const [failed, setFailed] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState("recent");

  // Ask the server a moment after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    let live = true;
    fetch(`/api/doctor/patients${term.length >= 2 ? `?q=${encodeURIComponent(term)}` : ""}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((j) => {
        if (!live) return;
        setFailed(false);
        setRows(j.patients ?? []);
      })
      .catch(() => {
        if (!live) return;
        setFailed(true);
        setRows([]);
      });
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
        title={t("Patients", "রোগী")}
        description={rows ? t(`${total}${total >= 300 ? "+" : ""} patients · ${newThisMonth} new this month`, `${digits(lang, total)}${total >= 300 ? "+" : ""} জন রোগী · এই মাসে নতুন ${digits(lang, newThisMonth)} জন`) : t("Everyone you have seen.", "আপনার দেখা সব রোগী।")}
        hideTitleOnMobile={false}
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <label className="flex h-10 min-w-0 items-center gap-2 rounded-control md:flex-1 border border-border-secondary bg-background-primary px-3 focus-within:border-border-brand focus-within:shadow-focus-brand md:max-w-md">
          <Search size={16} className="text-icon-secondary" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Name, phone or Patient ID", "নাম, ফোন বা রোগীর আইডি")} className="min-w-0 flex-1 bg-transparent text-body-2 outline-none placeholder:text-text-tertiary focus-visible:shadow-none" aria-label={t("Search patients", "রোগী খুঁজুন")} />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label={t("Clear search", "মুছুন")} className="text-icon-secondary">
              <X size={16} aria-hidden />
            </button>
          )}
        </label>
        <div className="overflow-x-auto md:ml-auto">
          <SegmentedControl
            label={t("Sort", "সাজান")}
            size="sm"
            value={sort}
            onChange={setSort}
            segments={[
              { value: "recent", label: t("Recent", "সাম্প্রতিক") },
              { value: "visits", label: t("Most visits", "বেশি ভিজিট") },
              { value: "name", label: t("A–Z", "নাম") },
              { value: "due", label: t("Not seen 90+ days", "৯০+ দিন আসেননি") },
            ]}
          />
        </div>
      </div>

      {rows === null ? (
        <SkeletonPattern type="list-item" count={8} />
      ) : shown.length === 0 ? (
        <EmptyState
          type="no-data"
          title={failed ? t("Couldn't load your patients", "রোগীর তালিকা আনা যায়নি") : term ? t("No patient found", "রোগী পাওয়া যায়নি") : sort === "due" ? t("Everyone has been seen recently", "সবাই সম্প্রতি এসেছেন") : t("No patients yet", "এখনো কোনো রোগী নেই")}
          description={failed ? t("Check your internet and open this page again.", "ইন্টারনেট দেখে পেজটি আবার খুলুন।") : term ? t("Try the phone number or Patient ID.", "ফোন নম্বর বা রোগীর আইডি দিয়ে দেখুন।") : t("Patients appear here after their first visit.", "প্রথম ভিজিটের পর রোগীরা এখানে আসবেন।")}
        />
      ) : (
        <div className="overflow-hidden rounded-card border border-border-tertiary bg-background-primary">
          <div className="hidden grid-cols-[minmax(0,2fr)_110px_140px_70px_110px] gap-3 border-b border-border-tertiary bg-background-secondary px-4 py-2 text-tiny font-semibold uppercase tracking-wide text-text-tertiary md:grid">
            <span>{t("Patient", "রোগী")}</span>
            <span>{t("Patient ID", "আইডি")}</span>
            <span>{t("Phone", "ফোন")}</span>
            <span className="text-right">{t("Visits", "ভিজিট")}</span>
            <span className="text-right">{t("Last visit", "শেষ ভিজিট")}</span>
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
                        {[ageSexLabel(lang, p.age, p.gender), p.allergies && `${t("Allergy", "অ্যালার্জি")}: ${p.allergies}`, p.missed > 0 && t(`Missed ${p.missed}`, `${digits(lang, p.missed)} বার আসেননি`)].filter(Boolean).join(" · ") || "—"}
                        <span className="md:hidden"> · {phoneLabel(p.phone)}</span>
                      </span>
                    </span>
                  </span>
                  <span className="hidden font-mono text-label-4 text-text-secondary md:block">{p.patient_code ?? "—"}</span>
                  <span className="hidden text-body-2 text-text-secondary md:block">{phoneLabel(p.phone)}</span>
                  <span className="hidden text-right text-body-2 tabular-nums text-text-primary md:block">{digits(lang, p.visits)}</span>
                  <span className="text-right text-body-3 text-text-secondary md:text-body-2">{p.last_visit ? dateOnly(lang, p.last_visit) : t("New", "নতুন")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
