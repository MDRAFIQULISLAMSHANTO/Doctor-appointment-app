"use client";
// One patient, one screen: header, today's prescription and their history.
// Opening a patient without a visit still lets the doctor write straight
// away; the visit is created on save.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SegmentedControl, Skeleton, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { isoDate, nowSlot } from "@/lib/doctor/format";
import { dateOnly, digits } from "@/lib/i18n";
import { printPrescription, type PrintDoctor } from "@/lib/doctor/printRx";
import type { Medicine, Patient, PatientHistory, Prescription, Visit, VisitStatus } from "@/lib/doctor/types";
import { DoctorVideo, VideoStart } from "@/components/video/DoctorVideo";
import { useDoctor } from "../DoctorContext";
import { History } from "./History";
import { PatientHeader } from "./PatientHeader";
import { VisitMoney } from "./VisitMoney";
import { emptyForm, formHasContent, RxWriter, type RxForm, type SaveMode } from "./RxWriter";

type Loaded = PatientHistory & { linked: boolean };

export function Consultation({
  visit,
  patientId,
  hasNext,
  onBack,
  onSaved,
  onStatus,
  onAction,
  onRefresh,
}: {
  visit: Visit | null;
  patientId: string | null;
  hasNext: boolean;
  onBack: () => void;
  onSaved: (visit: Visit, mode: SaveMode) => void;
  onStatus: (visit: Visit, status: VisitStatus) => void;
  onAction: (visit: Visit, action: string) => void;
  onRefresh: (visit: Visit) => void;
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

  const { t } = useLang();
  const patient: Patient | null = history?.patient ?? visit?.patient ?? null;
  const draftKey = visit ? `rx:${visit.id}` : `rx:p:${pid}`;

  if (failed && !visit) {
    return <p className="p-8 text-center text-body-2 text-text-secondary">{t("That patient couldn't be opened. Search again.", "রোগীকে খোলা যায়নি। আবার খুঁজুন।")}</p>;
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
        onAction={(a) => visit && onAction(visit, a)}
        onRefresh={() => visit && onRefresh(visit)}
        onPatient={(p) => setHistory((h) => (h ? { ...h, patient: { ...h.patient, ...p } } : h))}
      />
      {visit && !loading && (
        <VisitMoney
          visit={visit}
          next={history?.prescriptions.find((r) => r.appointment_id === visit.id)?.next_appointment_date ?? null}
          booked={history?.visits.find((v) => v.id !== visit.id && v.status === "scheduled" && v.date >= isoDate()) ?? null}
          onChanged={() => { onRefresh(visit); setTick((x) => x + 1); }}
        />
      )}
      {visit?.video && visit.date === isoDate() && (visit.status === "scheduled" || visit.status === "checked-in") && <VideoStart visit={visit} onStart={() => onStatus(visit, "in-consultation")} />}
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
          onStatus={onStatus}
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
        remarks: existing.private_remarks ?? "",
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
  onStatus,
  onSaved,
}: {
  draftKey: string;
  visit: Visit | null;
  patient: Patient;
  history: Loaded | null;
  hasNext: boolean;
  onStatus: (visit: Visit, status: VisitStatus) => void;
  onSaved: (v: Visit, mode: SaveMode) => Promise<void>;
}) {
  const { doctor } = useDoctor();
  const { t, lang } = useLang();
  const { show } = useToast();
  const init = useMemo(() => initialForm(visit, history, draftKey), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState<RxForm>(init.form);
  const [saving, setSaving] = useState<SaveMode | null>(null);
  const [draftNote, setDraftNote] = useState(init.existing ? t("Already saved. If you change it, the earlier version is kept.", "আগেই রাখা হয়েছে। বদলালে আগের সংস্করণও থাকবে।") : "");
  const [tab, setTab] = useState("rx");
  const initialJson = useRef(JSON.stringify(init.form));

  // Draft autosave: nothing is lost when the doctor jumps to another patient.
  useEffect(() => {
    if (JSON.stringify(form) === initialJson.current) return;
    const timer = setTimeout(() => {
      try {
        if (formHasContent(form)) localStorage.setItem(draftKey, JSON.stringify(form));
        else localStorage.removeItem(draftKey);
        setDraftNote(t("Draft saved on this device", "খসড়া এই ডিভাইসে রাখা আছে"));
      } catch {
        /* storage full or blocked */
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [form, draftKey, t]);

  const printDoctor: PrintDoctor = doctor;

  const addMeds = (meds: Medicine[]) => {
    setForm((f) => {
      const have = new Set(f.medicines.map((m) => m.name.toLowerCase()));
      const fresh = meds.filter((m) => !have.has(m.name.toLowerCase()));
      return { ...f, medicines: [...f.medicines, ...fresh] };
    });
    show({ status: "success", title: meds.length === 1 ? t(`${meds[0].name} added`, `${meds[0].name} যোগ হয়েছে`) : t(`${meds.length} medicines added`, `${digits(lang, meds.length)}টি ওষুধ যোগ হয়েছে`) });
  };

  const save = useCallback(
    async (mode: SaveMode) => {
      if (saving) return;
      if (!formHasContent(form)) {
        show({ status: "warning", title: t("Nothing to save yet", "রাখার মতো কিছু নেই"), description: t("Add a complaint, diagnosis, medicine or advice.", "সমস্যা, রোগ, ওষুধ বা পরামর্শ লিখুন।") });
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
            private_remarks: form.remarks,
            medicines: form.medicines,
            vitals: form.vitals,
            fee: form.fee,
            next_appointment_date: form.next || null,
            complete: true,
          }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error ?? "Couldn't save the prescription.");
        // Keep the draft if the private remarks didn't reach the database.
        if (j.remarksSaved === false) show({ status: "warning", title: t("Prescription saved, private remarks not", "প্রেসক্রিপশন রাখা হয়েছে, নিজের মন্তব্য রাখা যায়নি"), description: t("They stay as a draft on this device. Save again in a minute.", "এগুলো এই ডিভাইসে খসড়া হিসেবে আছে। একটু পরে আবার রাখুন।") });
        else try {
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
        setDraftNote(t("Saved", "রাখা হয়েছে"));
        show({ status: "success", title: t("Prescription saved", "প্রেসক্রিপশন রাখা হয়েছে"), description: [who.name, who.patient_code].filter(Boolean).join(" · ") });
        await onSaved(savedVisit, mode);
      } catch (e) {
        show({ status: "error", title: t("Not saved", "রাখা হয়নি"), description: lang === "en" && e instanceof Error ? e.message : t("Try again.", "আবার চেষ্টা করুন।") });
      } finally {
        setSaving(null);
      }
    },
    [saving, form, visit, patient, draftKey, printDoctor, show, onSaved, t, lang],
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
        show({ status: "success", title: t(`Copied from ${dateOnly(lang, rx.created_at)}`, `${dateOnly(lang, rx.created_at)} থেকে নেওয়া হয়েছে`) });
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
      {/* On a phone the video sits above the prescription; on a wide screen, above the history. */}
      <div className="max-xl:contents xl:order-last xl:flex xl:w-[320px] xl:shrink-0 xl:flex-col xl:border-l xl:border-border-tertiary xl:bg-background-secondary">
      {visit?.video && visit.status === "in-consultation" && (
        <div className="order-first border-b border-border-tertiary bg-background-secondary max-xl:mx-auto max-xl:w-full max-xl:max-w-[480px]">
          <DoctorVideo visit={visit} doctor={doctor.name} onLater={() => onStatus(visit, "checked-in")} onNoShow={() => onStatus(visit, "no-show")} />
        </div>
      )}
      <aside className={tab === "history" ? "order-last bg-background-secondary" : "hidden bg-background-secondary xl:block"}>
        <div className="xl:sticky xl:top-0 xl:max-h-[calc(100dvh-56px)] xl:overflow-y-auto">{historyPanel}</div>
      </aside>
      </div>
      <div className="border-b border-border-tertiary bg-background-primary px-4 py-2 xl:hidden">
        <SegmentedControl
          label={t("View", "দেখুন")}
          size="sm"
          value={tab}
          onChange={setTab}
          segments={[{ value: "rx", label: t("Prescription", "প্রেসক্রিপশন") }, { value: "history", label: t("History", "আগের রেকর্ড"), count: pastCount }]}
        />
      </div>
      <div className={tab === "rx" ? "min-w-0 flex-1 bg-background-primary" : "hidden min-w-0 flex-1 bg-background-primary xl:block"}>
        <RxWriter form={form} setForm={setForm} onSave={save} saving={saving} draftNote={draftNote} canNext={hasNext} patient={patient} past={past} />
      </div>
    </div>
  );
}
