"use client";
// Previous prescriptions beside the writer. Any medicine adds with one tap;
// "Repeat" copies all of them; "Use all" copies the whole prescription.
import { useState } from "react";
import { ChevronDown, Copy, History as HistoryIcon, Plus, Printer, Repeat } from "lucide-react";
import { Button, Skeleton } from "@/components/ds";
import { cx } from "@/lib/cx";
import { useLang } from "@/components/i18n/LangProvider";
import { dateOnly, digits } from "@/lib/i18n";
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
  const { t, lang } = useLang();
  const missed = visits.filter((v) => v.status === "no-show");
  const [versions, setVersions] = useState<Record<string, { id: string; replaced_at: string; rx: Prescription }[] | "loading" | "failed">>({});
  const showVersions = async (id: string) => {
    setVersions((v) => ({ ...v, [id]: "loading" }));
    const r = await fetch(`/api/doctor/prescriptions/${id}`, { cache: "no-store" }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    setVersions((v) => ({ ...v, [id]: j?.versions ?? "failed" }));
  };
  const past = prescriptions.filter((r) => r.appointment_id !== currentVisitId);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const seen = visits.filter((v) => v.status === "checked-out").length;
  const first = visits.length ? visits[visits.length - 1].date : null;

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-border-tertiary px-4 py-3">
        <HistoryIcon size={16} className="text-icon-secondary" aria-hidden />
        <h2 className="text-label-2 font-semibold text-text-primary">{t("History", "আগের রেকর্ড")}</h2>
        {!loading && (
          <span className="ml-auto text-body-3 text-text-secondary">
            {seen ? t(`${seen} visit${seen > 1 ? "s" : ""}`, `${digits(lang, seen)} বার এসেছেন`) : t("New patient", "নতুন রোগী")}
            {first && seen > 0 ? t(` · since ${dateOnly(lang, first)}`, ` · ${dateOnly(lang, first)} থেকে`) : ""}
          </span>
        )}
      </div>

      {missed.length > 0 && (
        <p className="border-b border-border-tertiary px-4 py-2.5 text-body-3 text-text-secondary">
          <b className="font-medium text-status-error-dark">{t(`Missed ${missed.length} visit${missed.length > 1 ? "s" : ""}`, `${digits(lang, missed.length)} বার আসেননি`)}</b>: {missed.slice(0, 4).map((v) => dateOnly(lang, v.date)).join(", ")}
        </p>
      )}
      <div className="flex flex-col gap-3 p-3">
        {loading && [0, 1].map((i) => (
          <div key={i} className="space-y-2 rounded-12 border border-border-tertiary p-3">
            <Skeleton className="w-1/3" /><Skeleton /><Skeleton className="w-2/3" />
          </div>
        ))}
        {!loading && prescriptions.filter((r) => r.edited_at).map((r) => {
          const v = versions[r.id];
          return (
            <div key={`v-${r.id}`} className="rounded-12 border border-border-tertiary bg-background-primary px-3 py-2.5 text-body-3 text-text-secondary">
              <p>{t(`The prescription of ${dateOnly(lang, r.created_at)} was corrected on ${dateOnly(lang, r.edited_at!)}.`, `${dateOnly(lang, r.created_at)}-এর প্রেসক্রিপশন ${dateOnly(lang, r.edited_at!)} সংশোধন করা হয়েছে।`)}</p>
              {!v && <Button size="xs" variant="ghost" onClick={() => showVersions(r.id)}>{t("See the earlier version", "আগের সংস্করণ দেখুন")}</Button>}
              {v === "loading" && <p>{t("Loading…", "আনা হচ্ছে…")}</p>}
              {v === "failed" && <Button size="xs" variant="ghost" onClick={() => showVersions(r.id)}>{t("Couldn't load it. Try again", "আনা যায়নি। আবার চেষ্টা করুন")}</Button>}
              {Array.isArray(v) && v.map((x) => (
                <div key={x.id} className="mt-2 border-t border-border-tertiary pt-2">
                  <p className="text-text-primary">{x.rx.diagnosis || x.rx.complaints || t("Prescription", "প্রেসক্রিপশন")}</p>
                  {x.rx.medicines.map((m, i) => <p key={i}>{[m.name, m.dosage, m.frequency, m.duration, m.instructions].filter(Boolean).join(" · ")}</p>)}
                  {x.rx.investigations && <p>{t("Tests", "পরীক্ষা")}: {x.rx.investigations}</p>}
                  {x.rx.advice && <p>{t("Advice", "পরামর্শ")}: {x.rx.advice}</p>}
                </div>
              ))}
            </div>
          );
        })}
        {!loading && past.length === 0 && (
          <p className="px-2 py-6 text-center text-body-2 text-text-secondary">{t("No earlier prescriptions. Everything you write today shows here next time.", "আগের কোনো প্রেসক্রিপশন নেই। আজ যা লিখবেন পরের বার এখানে দেখাবে।")}</p>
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
                    <span className="block text-label-4 text-text-secondary">{dateOnly(lang, rx.created_at)}{rx.edited_at ? t(", corrected", ", সংশোধিত") : ""}</span>
                    <span className="block text-label-3 font-semibold text-text-primary">{rx.diagnosis || rx.complaints || t("Prescription", "প্রেসক্রিপশন")}</span>
                  </span>
                  <ChevronDown size={16} className={cx("mt-1 shrink-0 text-icon-tertiary transition-transform", open && "rotate-180")} aria-hidden />
                </button>
                {!open && <p className="px-3 pb-3 text-body-3 text-text-secondary">{t(`${rx.medicines.length} medicine${rx.medicines.length === 1 ? "" : "s"}`, `${digits(lang, rx.medicines.length)}টি ওষুধ`)}</p>}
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
                              title={t("Add to today", "আজকেরটায় যোগ করুন")}
                            >
                              <Plus size={16} aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {rx.advice && <p className="mt-2 whitespace-pre-line text-body-3 text-text-secondary"><b className="font-medium text-text-primary">{t("Advice", "পরামর্শ")}:</b> {rx.advice}</p>}
                    {rx.private_remarks && <p className="mt-2 whitespace-pre-line rounded-8 bg-background-secondary px-2.5 py-2 text-body-3 text-text-secondary"><b className="font-medium text-text-primary">{t("Private remarks", "নিজের মন্তব্য")}:</b> {rx.private_remarks}</p>}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {rx.medicines.length > 0 && (
                        <Button size="xs" variant="secondary" leftIcon={<Repeat size={14} aria-hidden />} onClick={() => onRepeat(rx.medicines)}>{t("Repeat medicines", "একই ওষুধ দিন")}</Button>
                      )}
                      <Button size="xs" variant="ghost" leftIcon={<Copy size={14} aria-hidden />} onClick={() => onUseAll(rx)}>{t("Use all", "সবটাই নিন")}</Button>
                      <Button size="xs" variant="ghost" iconOnly label={t("Print this prescription", "এই প্রেসক্রিপশন প্রিন্ট করুন")} leftIcon={<Printer size={14} />} onClick={() => onPrint(rx)} />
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
