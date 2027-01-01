"use client";
// Who is in the room: name, Patient ID with its barcode, age/sex, phone,
// blood group and allergies (always visible), plus the visit's status actions.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, MoreHorizontal, Pencil } from "lucide-react";
import { Badge, Button, Modal, Select, SegmentedControl, StatusBadge, TextInput, useToast } from "@/components/ds";
import { ChangeBooking } from "@/components/desk/ChangeBooking";
import { statusOf } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { reasonText } from "@/lib/booking/reasons";
import { ageSexLabel } from "@/lib/i18n";
import { isoDate, initials, phoneLabel, STATUS_TYPE } from "@/lib/doctor/format";
import { type Patient, type Visit, type VisitStatus } from "@/lib/doctor/types";
import { Barcode } from "../Barcode";
import { useDoctor } from "../DoctorContext";

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function PatientHeader({
  patient,
  visit,
  isNew,
  onBack,
  onStatus,
  onAction,
  onRefresh,
  onPatient,
}: {
  patient: Patient;
  visit: Visit | null;
  isNew: boolean;
  onBack: () => void;
  onStatus: (s: VisitStatus) => void;
  onAction: (action: string) => void;
  onRefresh: () => void;
  onPatient: (p: Patient) => void;
}) {
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState(false);
  const [changing, setChanging] = useState(false);
  const { t, lang } = useLang();
  const { doctor } = useDoctor();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const actions: [string, () => void][] = [];
  if (visit) {
    const st = visit.status;
    const today = visit.date === isoDate();
    const here = st === "checked-in" || st === "in-consultation";
    if (st === "scheduled" && today) actions.push([t("Arrived", "এসেছেন"), () => onStatus("checked-in")]);
    if (st === "checked-in") actions.push([t("Call in", "ভেতরে ডাকুন"), () => onStatus("in-consultation")]);
    if (st === "in-consultation") actions.push([t("Back to waiting", "অপেক্ষায় ফেরত"), () => onStatus("checked-in")]);
    if (doctor.full && today && (st === "scheduled" || st === "checked-in")) actions.push(visit.emergency ? [t("Not an emergency", "জরুরি নয়"), () => onAction("not-emergency")] : [t("Emergency, see next", "জরুরি, এর পরেই দেখব"), () => onAction("emergency")]);
    if (doctor.full && today && here) actions.push([t("Patient left early", "রোগী চলে গেছেন"), () => onStatus("left-early")]);
    if (st === "left-early" && today) actions.push([t("They came back", "ফিরে এসেছেন"), () => onStatus("checked-in")]);
    if (today && (st === "scheduled" || st === "checked-in")) actions.push([t("Didn't come", "আসেননি"), () => onStatus("no-show")]);
    if (st === "scheduled" || here) actions.push([t("Move or cancel", "সরান বা বাতিল করুন"), () => setChanging(true)]);
    if (st === "cancelled" && visit.date >= isoDate()) actions.push([t("Bring booking back", "বুকিং ফিরিয়ে আনুন"), () => onStatus("scheduled")]);
    if (st === "no-show" && today) actions.push([t("Not a no-show", "আসবেন, তালিকায় রাখুন"), () => onStatus("scheduled")]);
  }

  return (
    <div className="flex flex-wrap items-start gap-3 border-b border-border-tertiary bg-background-primary px-4 py-3 md:px-5">
      <Button size="xs" variant="ghost" iconOnly label="Back to the queue" leftIcon={<ChevronLeft size={20} />} onClick={onBack} className="lg:hidden" />
      <span className="grid size-11 shrink-0 place-items-center rounded-control bg-brand-subtle text-label-2 font-semibold text-text-brand" aria-hidden>
        {initials(patient.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="text-h6 font-semibold text-text-primary sm:truncate">{patient.name}</h2>
          {patient.patient_code && <span className="rounded-6 bg-background-tertiary px-1.5 py-0.5 font-mono text-label-4 text-text-secondary">{patient.patient_code}</span>}
          {isNew && <Badge color="sky" size="sm">{t("New to you", "নতুন রোগী")}</Badge>}
        </div>
        <p className="mt-0.5 text-body-3 text-text-secondary sm:truncate">
          {[ageSexLabel(lang, patient.age, patient.gender), phoneLabel(patient.phone), patient.blood_group && t(`Blood ${patient.blood_group}`, `রক্ত ${patient.blood_group}`)].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {patient.allergies ? (
            <span className="inline-flex items-center gap-1 rounded-6 bg-status-error-lighter px-2 py-0.5 text-label-4 font-medium text-status-error-dark">
              <AlertTriangle size={12} aria-hidden /> {t("Allergy", "অ্যালার্জি")}: {patient.allergies}
            </span>
          ) : (
            patient.id && (
              <button type="button" onClick={() => setEdit(true)} className="text-label-4 text-text-tertiary hover:text-text-brand">
                {t("+ Allergies, blood group", "+ অ্যালার্জি, রক্তের গ্রুপ")}
              </button>
            )
          )}
          {patient.told?.allergies && (
            <span className="inline-flex items-center gap-1 rounded-6 bg-status-error-lighter px-2 py-0.5 text-label-4 font-medium text-status-error-dark">
              <AlertTriangle size={12} aria-hidden /> {t("Patient says allergic to", "রোগী বলেছেন অ্যালার্জি")}: {patient.told.allergies}
            </span>
          )}
          {patient.told?.conditions && <span className="rounded-6 bg-background-tertiary px-2 py-0.5 text-label-4 font-medium text-text-primary">{t("Long-term", "দীর্ঘদিনের রোগ")}: {patient.told.conditions}</span>}
          {patient.told?.no_conditions && <span className="text-body-3 text-text-secondary">{t("Says no long-term conditions", "রোগী বলেছেন দীর্ঘদিনের রোগ নেই")}</span>}
          {visit?.status === "cancelled" && visit.cancel_reason && <span className="text-body-3 text-text-secondary">{reasonText(lang, visit.cancel_reason, true)}</span>}
          {visit?.problem_text && <span className="min-w-0 text-body-3 text-text-secondary sm:truncate">“{visit.problem_text}”</span>}
        </div>
      </div>
      {patient.patient_code && (
        <div className="hidden flex-col items-center sm:flex" title="Patient ID barcode (printed on the prescription)">
          <Barcode value={patient.patient_code} height={28} width={1.2} />
        </div>
      )}
      <div className="flex items-center gap-1">
        <span className="max-sm:hidden">
          {visit ? <StatusBadge type={STATUS_TYPE[visit.status]}>{statusOf(lang, visit.status).label}</StatusBadge> : <Badge color="gray">{t("Not in today's queue", "আজকের তালিকায় নেই")}</Badge>}
        </span>
        {patient.id && <Button size="xs" variant="ghost" iconOnly label="Edit patient details" leftIcon={<Pencil size={16} />} onClick={() => setEdit(true)} />}
        {actions.length > 0 && (
          <div className="relative" ref={menuRef}>
            <Button size="xs" variant="ghost" iconOnly label="Visit actions" leftIcon={<MoreHorizontal size={18} />} onClick={() => setMenu((m) => !m)} aria-expanded={menu} />
            {menu && (
              <ul role="menu" className="absolute right-0 top-9 z-[var(--z-index-dropdown)] w-52 rounded-12 border border-border-tertiary bg-background-primary p-1 shadow-layered-md">
                {actions.map(([label, run]) => (
                  <li key={label}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        run();
                      }}
                      className="w-full rounded-8 px-3 py-2 text-left text-label-3 text-text-primary hover:bg-background-hover"
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {visit && changing && <ChangeBooking visit={{ id: visit.id, name: patient.name, date: visit.date, time: visit.time_slot }} canMove={visit.status === "scheduled"} onClose={() => setChanging(false)} onDone={() => { setChanging(false); onRefresh(); }} />}
      {patient.id && edit && <EditPatient open onClose={() => setEdit(false)} patient={patient} onSaved={onPatient} />}
    </div>
  );
}

function EditPatient({ open, onClose, patient, onSaved }: { open: boolean; onClose: () => void; patient: Patient; onSaved: (p: Patient) => void }) {
  const { show } = useToast();
  const { t } = useLang();
  // Mounted only while open, so it starts from the current details.
  const [f, setF] = useState({ name: patient.name, age: patient.age?.toString() ?? "", gender: patient.gender ?? "", blood_group: patient.blood_group ?? "", allergies: patient.allergies ?? "" });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const res = await fetch(`/api/doctor/patients/${patient.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // Empty strings clear blood group and allergies on the server.
      body: JSON.stringify({ ...f, age: f.age === "" ? null : Number(f.age), gender: f.gender || null }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setSaving(false);
    if (!res) return show({ status: "error", title: t("This needs the internet. Try again when you're back online.", "এর জন্য ইন্টারনেট লাগবে। সংযোগ ফিরলে আবার চেষ্টা করুন।") });
    if (!res.ok) return show({ status: "error", title: t("Couldn't save. Try again.", "রাখা যায়নি। আবার চেষ্টা করুন।") });
    onSaved(json.patient);
    show({ status: "success", title: t("Patient details saved", "রোগীর তথ্য রাখা হয়েছে") });
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={t("Patient details", "রোগীর তথ্য")}
      description={patient.patient_code ? t(`Patient ID ${patient.patient_code}`, `রোগী আইডি ${patient.patient_code}`) : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("Back", "ফিরে যান")}</Button>
          <Button onClick={save} loading={saving}>{t("Save", "রাখুন")}</Button>
        </>
      }
    >
      <div className="mt-2 flex flex-col gap-3">
        <TextInput label={t("Full name", "পুরো নাম")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid grid-cols-[110px_1fr] items-center gap-3">
          <TextInput label={t("Age", "বয়স")} inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
          <SegmentedControl label={t("Sex", "লিঙ্গ")} fullWidth value={f.gender} onChange={(v) => setF({ ...f, gender: v })} segments={[{ value: "male", label: t("Male", "পুরুষ") }, { value: "female", label: t("Female", "নারী") }, { value: "other", label: t("Other", "অন্যান্য") }]} />
        </div>
        <Select label={t("Blood group", "রক্তের গ্রুপ")} value={f.blood_group} onChange={(e) => setF({ ...f, blood_group: e.target.value })} placeholder={t("Not known", "জানা নেই")} options={BLOOD.map((b) => ({ value: b, label: b }))} />
        <TextInput label={t("Allergies", "অ্যালার্জি")} value={f.allergies} onChange={(e) => setF({ ...f, allergies: e.target.value })} placeholder="e.g. Penicillin, sulfa drugs" optional />
        <p className="text-body-3 text-text-secondary">{t(`Phone: ${phoneLabel(patient.phone)}. To change it, ask the patient to update it in their account.`, `ফোন: ${phoneLabel(patient.phone)}। বদলাতে রোগীকে নিজের অ্যাকাউন্ট থেকে বদলাতে বলুন।`)}</p>
      </div>
    </Modal>
  );
}
