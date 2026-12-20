"use client";
// One patient, one screen: header, today's prescription and their history.
// Opening a patient without a visit still lets the doctor write straight
// away; the visit is created on save.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SegmentedControl, Skeleton, useToast } from "@/components/ds";
import { isoDate, nowSlot } from "@/lib/doctor/format";
import { printPrescription, type PrintDoctor } from "@/lib/doctor/printRx";
import type { Medicine, Patient, PatientHistory, Prescription, Visit, VisitStatus } from "@/lib/doctor/types";
import { useDoctor } from "../DoctorContext";
import { History } from "./History";
import { PatientHeader } from "./PatientHeader";
import { emptyForm, formHasContent, RxWriter, type RxForm, type SaveMode } from "./RxWriter";

type Loaded = PatientHistory & { linked: boolean };

export function Consultation({
  visit,
  patientId,
  hasNext,
  onBack,
  onSaved,
  onStatus,
}: {
  visit: Visit | null;
  patientId: string | null;
  hasNext: boolean;
  onBack: () => void;
  onSaved: (visit: Visit, mode: SaveMode) => void;
  onStatus: (visit: Visit, status: VisitStatus) => void;
}) {
  const pid = visit?.patient?.id || patientId || "";
  const [history, setHistory] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(!!pid);
  const [failed, setFailed] = useState(false);

  const [tick, setTick] = useState(0);

  // The workspace remounts this pane per visit; pid only changes here when a
  // guest booking gets its patient record on first save.
  useEffect(() => {
    if (!pid) return;
    let live = true;
    fetch(`/api/doctor/patients/${pid}`)
      .then(async (r) => {
        if (!live) return;
        if (!r.ok) setFailed(true);
        else {
          setHistory(await r.json());
          setFailed(false);
        }
      })
      .catch(() => live && setFailed(true))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [pid, tick]);

  const patient: Patient | null = history?.patient ?? visit?.patient ?? null;
  const draftKey = visit ? `rx:${visit.id}` : `rx:p:${pid}`;

  if (failed && !visit) {
    return <p className="p-8 text-center text-body-2 text-text-secondary">That patient couldn&apos;t be opened. Search again.</p>;
  }
  if (!patient) {
    return (
      <div className="space-y-3 p-5">
        <Skeleton shape="heading" />
        <Skeleton className="w-1/2" />
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      <PatientHeader
        patient={patient}
        visit={visit}
        isNew={history ? !history.linked : false}
        onBack={onBack}
        onStatus={(s) => visit && onStatus(visit, s)}
        onPatient={(p) => setHistory((h) => (h ? { ...h, patient: { ...h.patient, ...p } } : h))}
      />
      {loading ? (
        <div className="space-y-4 p-5">
          <Skeleton className="h-10" /><Skeleton className="h-24" /><Skeleton className="h-24" />
        </div>
      ) : (
        <Body
          key={draftKey}
          draftKey={draftKey}
          visit={visit}
          patient={patient}
          history={history}
          hasNext={hasNext}
          onSaved={async (v, mode) => {
            onSaved(v, mode);
            setTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}

function initialForm(visit: Visit | null, history: Loaded | null, draftKey: string): { form: RxForm; existing: Prescription | null } {
  const existing = visit ? history?.prescriptions.find((r) => r.appointment_id === visit.id) ?? null : null;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) return { form: { ...emptyForm(), ...JSON.parse(raw) }, existing };
    } catch {
      /* ignore a broken draft */
    }
  }
  if (existing) {
    return {
      existing,
      form: {
        vitals: existing.vitals ?? {},
        complaints: existing.complaints ?? "",
        diagnosis: existing.diagnosis ?? "",
        medicines: existing.medicines,
        investigations: existing.investigations ?? "",
        advice: existing.advice ?? "",
        notes: existing.notes ?? "",
        fee: existing.fee != null ? String(existing.fee) : "",
        next: existing.next_appointment_date ?? "",
      },
    };
  }
  const lastFee = history?.prescriptions.find((r) => r.fee)?.fee;
  return { existing: null, form: { ...emptyForm(visit?.problem_text ?? ""), fee: visit?.fee ? String(visit.fee) : lastFee ? String(lastFee) : "" } };
}

function Body({
  draftKey,
  visit,
  patient,
  history,
  hasNext,
  onSaved,
}: {
  draftKey: string;
  visit: Visit | null;
  patient: Patient;
  history: Loaded | null;
  hasNext: boolean;
  onSaved: (v: Visit, mode: SaveMode) => Promise<void>;
}) {
  const { doctor } = useDoctor();
  const { show } = useToast();
  const init = useMemo(() => initialForm(visit, history, draftKey), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState<RxForm>(init.form);
  const [saving, setSaving] = useState<SaveMode | null>(null);
  const [draftNote, setDraftNote] = useState(init.existing ? "Saved prescription. Changes update it." : "");
  const [tab, setTab] = useState("rx");
  const initialJson = useRef(JSON.stringify(init.form));

  // Draft autosave: nothing is lost when the doctor jumps to another patient.
  useEffect(() => {
    if (JSON.stringify(form) === initialJson.current) return;
    const t = setTimeout(() => {
      try {
        if (formHasContent(form)) localStorage.setItem(draftKey, JSON.stringify(form));
        else localStorage.removeItem(draftKey);
        setDraftNote("Draft saved on this device");
      } catch {
        /* storage full or blocked */
      }
    }, 500);
    return () => clearTimeout(t);
  }, [form, draftKey]);

  const printDoctor: PrintDoctor = doctor;

  const addMeds = (meds: Medicine[]) => {
    setForm((f) => {
      const have = new Set(f.medicines.map((m) => m.name.toLowerCase()));
      const fresh = meds.filter((m) => !have.has(m.name.toLowerCase()));
      return { ...f, medicines: [...f.medicines, ...fresh] };
    });
    show({ status: "success", title: meds.length === 1 ? `${meds[0].name} added` : `${meds.length} medicines added` });
  };

  const save = useCallback(
    async (mode: SaveMode) => {
      if (saving) return;
      if (!formHasContent(form)) {
        show({ status: "warning", title: "Nothing to save yet", description: "Add a complaint, diagnosis, medicine or advice." });
        return;
      }
      setSaving(mode);
      try {
        let v = visit;
        if (!v) {
          const res = await fetch("/api/doctor/visits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ patient_id: patient.id, date: isoDate(), time_slot: nowSlot() }),
          });
          const j = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(j.error ?? "Couldn't start the visit.");
          v = j.visit as Visit;
        }
        const res = await fetch("/api/doctor/prescriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointment_id: v.id,
            complaints: form.complaints,
            diagnosis: form.diagnosis,
            investigations: form.investigations,
            advice: form.advice,
            notes: form.notes,
            medicines: form.medicines,
            vitals: form.vitals,
            fee: form.fee,
            next_appointment_date: form.next || null,
            complete: true,
          }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error ?? "Couldn't save the prescription.");
        try {
          localStorage.removeItem(draftKey);
        } catch {
          /* ignore */
        }
        const savedVisit: Visit = { ...(j.visit ?? v), has_rx: true };
        const who = savedVisit.patient ?? patient;
        if (mode === "print") {
          printPrescription(printDoctor, { ...patient, ...who, allergies: patient.allergies, blood_group: patient.blood_group }, {
            date: savedVisit.date,
            ...form,
            next_appointment_date: form.next || null,
          });
        }
        setDraftNote("Saved");
        show({ status: "success", title: "Prescription saved", description: [who.name, who.patient_code].filter(Boolean).join(" · ") });
        await onSaved(savedVisit, mode);
      } catch (e) {
        show({ status: "error", title: "Not saved", description: e instanceof Error ? e.message : "Try again." });
      } finally {
        setSaving(null);
      }
    },
    [saving, form, visit, patient, draftKey, printDoctor, show, onSaved],
  );

  const prescriptions = history?.prescriptions ?? [];
  const pastCount = prescriptions.filter((r) => r.appointment_id !== visit?.id).length;
  const past = useMemo(
    () =>
      (history?.prescriptions ?? [])
        .filter((r) => r.appointment_id !== visit?.id)
        .slice(0, 3)
        .map((r) => ({ date: r.created_at.slice(0, 10), diagnosis: r.diagnosis ?? "", medicines: r.medicines.map((m) => m.name) })),
    [history?.prescriptions, visit?.id],
  );

  const historyPanel = (
    <History
      prescriptions={prescriptions}
      visits={history?.visits ?? []}
      loading={false}
      currentVisitId={visit?.id ?? null}
      onAddMed={(m) => addMeds([m])}
      onRepeat={addMeds}
      onUseAll={(rx) => {
        setForm((f) => ({
          ...f,
          complaints: f.complaints || rx.complaints || "",
          diagnosis: rx.diagnosis || f.diagnosis,
          investigations: rx.investigations || f.investigations,
          advice: rx.advice || f.advice,
          medicines: rx.medicines.length ? rx.medicines : f.medicines,
        }));
        show({ status: "success", title: "Copied from " + new Date(rx.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) });
        setTab("rx");
      }}
      onPrint={(rx) =>
        printPrescription(printDoctor, patient, {
          date: rx.created_at.slice(0, 10),
          complaints: rx.complaints,
          diagnosis: rx.diagnosis,
          investigations: rx.investigations,
          advice: rx.advice,
          notes: rx.notes,
          medicines: rx.medicines,
          vitals: rx.vitals,
          next_appointment_date: rx.next_appointment_date,
        })
      }
    />
  );

  return (
    <div className="flex flex-1 flex-col xl:flex-row">
      <div className="border-b border-border-tertiary bg-background-primary px-4 py-2 xl:hidden">
        <SegmentedControl
          label="View"
          size="sm"
          value={tab}
          onChange={setTab}
          segments={[{ value: "rx", label: "Prescription" }, { value: "history", label: "History", count: pastCount }]}
        />
      </div>
      <div className={tab === "rx" ? "min-w-0 flex-1 bg-background-primary" : "hidden min-w-0 flex-1 bg-background-primary xl:block"}>
        <RxWriter form={form} setForm={setForm} onSave={save} saving={saving} draftNote={draftNote} canNext={hasNext} patient={patient} past={past} />
      </div>
      <aside className={tab === "history" ? "bg-background-secondary xl:w-[320px] xl:shrink-0 xl:border-l xl:border-border-tertiary" : "hidden bg-background-secondary xl:block xl:w-[320px] xl:shrink-0 xl:border-l xl:border-border-tertiary"}>
        <div className="xl:sticky xl:top-0 xl:max-h-[calc(100dvh-56px)] xl:overflow-y-auto">{historyPanel}</div>
      </aside>
    </div>
  );
}
