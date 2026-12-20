"use client";
// The prescription, written top to bottom with as few taps as possible:
// vitals → complaints / diagnosis → ℞ (one line per medicine, chips for dose,
// duration and timing) → tests / advice → follow-up and fee → Save & print.
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { GripVertical, Printer, Save, SkipForward, Trash2 } from "lucide-react";
import { Button } from "@/components/ds";
import { cx } from "@/lib/cx";
import { addDays, fullDate, isoDate } from "@/lib/doctor/format";
import type { Medicine, Patient, Vitals } from "@/lib/doctor/types";
import { useDoctor } from "../DoctorContext";
import { AiBar, type AiContext } from "./AiAssist";
import { Chip, ChipRow, hasPhrase, togglePhrase } from "./Chips";
import { MedicinePicker } from "./MedicinePicker";

export type RxForm = {
  vitals: Vitals;
  complaints: string;
  diagnosis: string;
  medicines: Medicine[];
  investigations: string;
  advice: string;
  notes: string;
  fee: string;
  next: string;
};
export type SaveMode = "save" | "print" | "next";

export const emptyForm = (complaints = ""): RxForm => ({ vitals: {}, complaints, diagnosis: "", medicines: [], investigations: "", advice: "", notes: "", fee: "", next: "" });
export const formHasContent = (f: RxForm) =>
  !!(f.complaints.trim() || f.diagnosis.trim() || f.medicines.length || f.investigations.trim() || f.advice.trim());

const FREQ = ["1+0+1", "1+0+0", "0+0+1", "1+1+1", "0+1+0", "1+1+1+1", "When needed"];
const DURATION = ["3 days", "5 days", "7 days", "10 days", "14 days", "1 month", "3 months", "Continue"];
const TIMING = ["After food", "Before food", "খাবারের পরে", "খাবারের আগে", "At bedtime"];
const TESTS = ["CBC", "ESR", "RBS", "HbA1c", "S. Creatinine", "Lipid profile", "Uric acid", "Vitamin D", "X-ray", "USG", "MRI", "ECG"];
const ADVICE = ["Drink plenty of water", "Take rest", "Hot compress twice daily", "Avoid heavy lifting", "Do the exercises as shown", "Avoid oily and spicy food", "Come back with the reports"];
const FOLLOW: [string, number][] = [["3 days", 3], ["7 days", 7], ["15 days", 15], ["1 month", 30], ["3 months", 90]];
const VITALS: { key: keyof Vitals; label: string; unit: string; ph: string }[] = [
  { key: "bp", label: "BP", unit: "mmHg", ph: "120/80" },
  { key: "pulse", label: "Pulse", unit: "/min", ph: "72" },
  { key: "temp", label: "Temp", unit: "°F", ph: "98.6" },
  { key: "weight", label: "Weight", unit: "kg", ph: "65" },
  { key: "spo2", label: "SpO₂", unit: "%", ph: "98" },
];

// Same look as the design-system fields: pill for one line, 16 px corners for text areas.
const field = "border border-border-secondary bg-background-primary px-3 text-body-2 text-text-primary shadow-regular-xs outline-none transition-[border-color,box-shadow] duration-100 placeholder:text-text-tertiary hover:border-icon-tertiary focus:border-border-brand focus:shadow-focus-brand";
const box = cx(field, "rounded-control");
const area = cx(field, "w-full resize-y rounded-16 px-4 py-2.5");
const within = "focus-within:border-border-brand focus-within:shadow-focus-brand";

function Heading({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-tiny font-semibold uppercase tracking-wide text-text-tertiary">{children}</h3>
      {aside}
    </div>
  );
}

export function RxWriter({
  form,
  setForm,
  onSave,
  saving,
  draftNote,
  canNext,
  patient,
  past = [],
}: {
  form: RxForm;
  setForm: Dispatch<SetStateAction<RxForm>>;
  onSave: (mode: SaveMode) => void;
  saving: SaveMode | null;
  draftNote?: string;
  canNext: boolean;
  /** Clinical details for the AI assistant; the name and phone are never sent. */
  patient?: Patient;
  past?: AiContext["past"];
}) {
  const { symbol } = useDoctor();
  const [openRow, setOpenRow] = useState<number | null>(null);
  const today = isoDate();
  const set = <K extends keyof RxForm>(k: K, v: RxForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setMed = (i: number, patch: Partial<Medicine>) => setForm((f) => ({ ...f, medicines: f.medicines.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  const removeMed = (i: number) => {
    setForm((f) => ({ ...f, medicines: f.medicines.filter((_, j) => j !== i) }));
    setOpenRow(null);
  };
  const addMed = (m: Medicine) => {
    // A medicine the doctor already gives with a full dose needs no editing.
    setOpenRow(m.frequency && m.duration ? null : form.medicines.length);
    setForm((f) => ({ ...f, medicines: [...f.medicines, m] }));
  };
  const addPhrase = (k: "diagnosis" | "investigations" | "advice", phrase: string) =>
    setForm((f) => (hasPhrase(f[k], phrase) ? f : { ...f, [k]: togglePhrase(f[k], phrase) }));
  const aiContext: AiContext = {
    age: patient?.age ?? null,
    gender: patient?.gender ?? null,
    allergies: patient?.allergies ?? null,
    vitals: form.vitals,
    complaints: form.complaints,
    diagnosis: form.diagnosis,
    medicines: form.medicines,
    investigations: form.investigations,
    advice: form.advice,
    past,
  };
  const moveMed = (from: number, to: number) =>
    setForm((f) => {
      if (to < 0 || to >= f.medicines.length) return f;
      const list = [...f.medicines];
      const [m] = list.splice(from, 1);
      list.splice(to, 0, m);
      return { ...f, medicines: list };
    });

  // Ctrl+Enter = Save & print, Ctrl+S = Save.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        onSave("print");
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSave("save");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSave]);

  return (
    <div className="flex flex-col">
      <div className="space-y-6 p-4 md:p-5">
        {/* Vitals */}
        <section aria-labelledby="rx-vitals">
          <Heading><span id="rx-vitals">On examination</span></Heading>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.35fr_1fr_1fr_1fr_1fr]">
            {VITALS.map((v) => (
              <label key={v.key} className={cx(box, "flex h-10 items-center gap-1.5 px-2.5", within)}>
                <span className="text-label-4 text-text-secondary">{v.label}</span>
                <input
                  value={form.vitals[v.key] ?? ""}
                  onChange={(e) => set("vitals", { ...form.vitals, [v.key]: e.target.value.slice(0, 12) })}
                  placeholder={v.ph}
                  inputMode={v.key === "bp" ? "text" : "decimal"}
                  className="w-full min-w-0 bg-transparent text-right text-body-2 tabular-nums outline-none placeholder:text-text-tertiary focus-visible:shadow-none"
                />
                <span className="text-tiny text-text-tertiary">{v.unit}</span>
              </label>
            ))}
          </div>
        </section>

        {/* Complaints + diagnosis */}
        <div className="grid gap-4 md:grid-cols-2">
          <section>
            <Heading>Chief complaints</Heading>
            <textarea value={form.complaints} onChange={(e) => set("complaints", e.target.value)} rows={3} placeholder="e.g. Low back pain for 2 weeks, worse on bending" className={area} />
          </section>
          <section>
            <Heading>Diagnosis</Heading>
            <textarea value={form.diagnosis} onChange={(e) => set("diagnosis", e.target.value)} rows={3} placeholder="e.g. Mechanical low back pain" className={area} />
          </section>
        </div>

        <AiBar
          context={aiContext}
          added={{
            diagnosis: (s) => hasPhrase(form.diagnosis, s),
            test: (s) => hasPhrase(form.investigations, s),
            advice: (s) => hasPhrase(form.advice, s),
            medicine: (s) => form.medicines.some((m) => m.name.toLowerCase() === s.toLowerCase()),
          }}
          onAdd={{
            diagnosis: (s) => addPhrase("diagnosis", s),
            test: (s) => addPhrase("investigations", s),
            advice: (s) => addPhrase("advice", s),
            medicine: (m) => {
              if (!form.medicines.some((x) => x.name.toLowerCase() === m.name.toLowerCase())) addMed(m);
            },
          }}
        />

        {/* Medicines */}
        <section aria-labelledby="rx-meds">
          <Heading aside={form.medicines.length > 0 && <span className="text-tiny text-text-tertiary">{form.medicines.length} medicine{form.medicines.length > 1 ? "s" : ""}</span>}>
            <span id="rx-meds" className="flex items-center gap-2"><span className="font-serif text-h6 normal-case text-text-brand">℞</span> Medicines</span>
          </Heading>
          <ol className="mb-2 flex flex-col gap-1.5">
            {form.medicines.map((m, i) => {
              const open = openRow === i;
              return (
                <li key={i} className={cx("rounded-12 border transition-colors", open ? "border-border-brand bg-background-primary shadow-regular-xs" : "border-border-tertiary bg-background-primary hover:border-border-secondary")}>
                  <div className="flex items-center gap-2 px-2 py-1.5">
                    <span className="flex flex-col" aria-hidden={!open}>
                      {open ? (
                        <>
                          <button type="button" onClick={() => moveMed(i, i - 1)} className="text-icon-tertiary hover:text-icon-primary disabled:opacity-30" disabled={i === 0} aria-label="Move up">▲</button>
                          <button type="button" onClick={() => moveMed(i, i + 1)} className="text-icon-tertiary hover:text-icon-primary disabled:opacity-30" disabled={i === form.medicines.length - 1} aria-label="Move down">▼</button>
                        </>
                      ) : (
                        <GripVertical size={14} className="text-icon-tertiary" />
                      )}
                    </span>
                    <span className="w-5 text-label-3 font-semibold text-text-tertiary tabular-nums">{i + 1}.</span>
                    {open ? (
                      <div className="grid min-w-0 flex-1 grid-cols-[1fr_96px] gap-2 sm:grid-cols-[1fr_110px]">
                        <input value={m.name} onChange={(e) => setMed(i, { name: e.target.value })} className={cx(box, "h-9 font-medium")} aria-label="Medicine name" />
                        <input value={m.dosage} onChange={(e) => setMed(i, { dosage: e.target.value })} placeholder="500 mg" className={cx(box, "h-9")} aria-label="Strength" />
                      </div>
                    ) : (
                      <button type="button" onClick={() => setOpenRow(i)} className="min-w-0 flex-1 py-1 text-left">
                        <span className="text-label-3 font-medium text-text-primary">{m.name}</span>
                        {m.dosage && <span className="text-body-2 text-text-secondary"> {m.dosage}</span>}
                        <span className="block truncate text-body-3 text-text-secondary">
                          {[m.frequency, m.duration, m.instructions].filter(Boolean).join("  ·  ") || <span className="text-status-warning-dark">Tap to set dose</span>}
                        </span>
                      </button>
                    )}
                    <Button size="xs" variant="ghost" iconOnly label={`Remove ${m.name}`} leftIcon={<Trash2 size={16} />} onClick={() => removeMed(i)} />
                  </div>
                  {open && (
                    <div className="space-y-2 border-t border-border-tertiary px-3 py-2.5 sm:pl-[60px]">
                      <ChipRow label="Dose">
                        {FREQ.map((f) => <Chip key={f} active={m.frequency === f} onClick={() => setMed(i, { frequency: m.frequency === f ? "" : f })}>{f}</Chip>)}
                        <input value={FREQ.includes(m.frequency) ? "" : m.frequency} onChange={(e) => setMed(i, { frequency: e.target.value })} placeholder="Other" className={cx(box, "h-7 w-24 px-2 text-label-4")} aria-label="Other dose" />
                      </ChipRow>
                      <ChipRow label="For">
                        {DURATION.map((d) => <Chip key={d} active={m.duration === d} onClick={() => setMed(i, { duration: m.duration === d ? "" : d })}>{d}</Chip>)}
                        <input value={DURATION.includes(m.duration) ? "" : m.duration} onChange={(e) => setMed(i, { duration: e.target.value })} placeholder="Other" className={cx(box, "h-7 w-24 px-2 text-label-4")} aria-label="Other duration" />
                      </ChipRow>
                      <ChipRow label="When">
                        {TIMING.map((t) => <Chip key={t} active={m.instructions === t} onClick={() => setMed(i, { instructions: m.instructions === t ? "" : t })}>{t}</Chip>)}
                        <input value={TIMING.includes(m.instructions) ? "" : m.instructions} onChange={(e) => setMed(i, { instructions: e.target.value })} placeholder="Other" className={cx(box, "h-7 w-28 px-2 text-label-4")} aria-label="Other instruction" />
                      </ChipRow>
                      <div className="flex justify-end">
                        <Button size="xs" variant="tertiary" onClick={() => setOpenRow(null)}>Done</Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <MedicinePicker onAdd={addMed} />
        </section>

        {/* Tests + advice */}
        <div className="grid gap-4 md:grid-cols-2">
          <section>
            <Heading>Investigations</Heading>
            <textarea value={form.investigations} onChange={(e) => set("investigations", e.target.value)} rows={3} placeholder="Tests to do" className={area} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TESTS.map((t) => <Chip key={t} active={hasPhrase(form.investigations, t)} onClick={() => set("investigations", togglePhrase(form.investigations, t))}>{t}</Chip>)}
            </div>
          </section>
          <section>
            <Heading>Advice</Heading>
            <textarea value={form.advice} onChange={(e) => set("advice", e.target.value)} rows={3} placeholder="Advice for the patient" className={area} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ADVICE.map((t) => <Chip key={t} active={hasPhrase(form.advice, t)} onClick={() => set("advice", togglePhrase(form.advice, t))}>{t}</Chip>)}
            </div>
          </section>
        </div>

        {/* Follow-up + fee */}
        <div className="grid gap-4 md:grid-cols-[1fr_200px]">
          <section>
            <Heading aside={form.next && <span className="text-label-4 text-text-brand">{fullDate(form.next)}</span>}>Next visit</Heading>
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip active={!form.next} onClick={() => set("next", "")}>None</Chip>
              {FOLLOW.map(([label, days]) => {
                const d = addDays(today, days);
                return <Chip key={label} active={form.next === d} onClick={() => set("next", form.next === d ? "" : d)}>{label}</Chip>;
              })}
              <input type="date" value={form.next} min={today} onChange={(e) => set("next", e.target.value)} className={cx(box, "h-7 px-2 text-label-4")} aria-label="Pick the next visit date" />
            </div>
          </section>
          <section>
            <Heading>Fee</Heading>
            <label className={cx(box, "flex h-10 items-center gap-2", within)}>
              <span className="text-body-2 text-text-secondary">{symbol}</span>
              <input value={form.fee} onChange={(e) => set("fee", e.target.value.replace(/[^\d]/g, "").slice(0, 7))} inputMode="numeric" placeholder="0" className="w-full min-w-0 bg-transparent text-body-1 font-medium tabular-nums outline-none placeholder:text-text-tertiary focus-visible:shadow-none" aria-label="Fee" />
            </label>
          </section>
        </div>

        <details className="group">
          <summary className="cursor-pointer list-none text-label-4 text-text-secondary hover:text-text-primary">
            <span className="group-open:hidden">+ Add a private note</span>
            <span className="hidden group-open:inline">Private note (printed under advice)</span>
          </summary>
          <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} className={cx(area, "mt-2")} aria-label="Note" />
        </details>
      </div>

      {/* Sticky actions */}
      <div className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-10 flex items-center justify-end gap-2 border-t border-border-tertiary bg-background-primary/95 px-4 py-3 backdrop-blur md:bottom-0 md:px-5">
        <span className="mr-auto text-body-3 text-text-tertiary max-sm:sr-only" aria-live="polite">{draftNote}</span>
        <Button size="sm" variant="secondary" leftIcon={<Save size={16} aria-hidden />} loading={saving === "save"} disabled={!!saving} onClick={() => onSave("save")} title="Save (Ctrl+S)" className="max-sm:hidden">
          Save
        </Button>
        <Button size="sm" variant="secondary" iconOnly label="Save" leftIcon={<Save size={16} />} loading={saving === "save"} disabled={!!saving} onClick={() => onSave("save")} className="sm:hidden" />
        {canNext && (
          <Button size="sm" variant="secondary" leftIcon={<SkipForward size={16} aria-hidden />} loading={saving === "next"} disabled={!!saving} onClick={() => onSave("next")}>
            Save & next
          </Button>
        )}
        <Button size="sm" leftIcon={<Printer size={16} aria-hidden />} loading={saving === "print"} disabled={!!saving} onClick={() => onSave("print")} title="Save and print (Ctrl+Enter)">
          Save & print
        </Button>
      </div>
    </div>
  );
}
