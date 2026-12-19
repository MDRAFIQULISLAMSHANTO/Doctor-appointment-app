"use client";
// Who is in the room: name, Patient ID with its barcode, age/sex, phone,
// blood group and allergies (always visible), plus the visit's status actions.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, MoreHorizontal, Pencil } from "lucide-react";
import { Badge, Button, Modal, Select, SegmentedControl, StatusBadge, TextInput, useToast } from "@/components/ds";
import { ageSex, initials, phoneLabel, STATUS_TYPE } from "@/lib/doctor/format";
import { STATUS_LABEL, type Patient, type Visit, type VisitStatus } from "@/lib/doctor/types";
import { Barcode } from "../Barcode";

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function PatientHeader({
  patient,
  visit,
  isNew,
  onBack,
  onStatus,
  onPatient,
}: {
  patient: Patient;
  visit: Visit | null;
  isNew: boolean;
  onBack: () => void;
  onStatus: (s: VisitStatus) => void;
  onPatient: (p: Patient) => void;
}) {
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const actions: [string, VisitStatus][] = [];
  if (visit) {
    if (visit.status === "scheduled") actions.push(["Check in", "checked-in"]);
    if (visit.status === "checked-in") actions.push(["Call in (In room)", "in-consultation"]);
    if (visit.status === "in-consultation" || visit.status === "checked-out") actions.push(["Back to waiting", "checked-in"]);
    if (visit.status !== "no-show" && visit.status !== "checked-out") actions.push(["Mark no-show", "no-show"]);
    if (visit.status !== "cancelled" && visit.status !== "checked-out") actions.push(["Cancel visit", "cancelled"]);
    if (visit.status === "cancelled" || visit.status === "no-show") actions.push(["Restore to booked", "scheduled"]);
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
          {isNew && <Badge color="sky" size="sm">New to you</Badge>}
        </div>
        <p className="mt-0.5 text-body-3 text-text-secondary sm:truncate">
          {[ageSex(patient), phoneLabel(patient.phone), patient.blood_group && `Blood ${patient.blood_group}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {patient.allergies ? (
            <span className="inline-flex items-center gap-1 rounded-6 bg-status-error-lighter px-2 py-0.5 text-label-4 font-medium text-status-error-dark">
              <AlertTriangle size={12} aria-hidden /> Allergy: {patient.allergies}
            </span>
          ) : (
            patient.id && (
              <button type="button" onClick={() => setEdit(true)} className="text-label-4 text-text-tertiary hover:text-text-brand">
                + Allergies, blood group
              </button>
            )
          )}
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
          {visit ? <StatusBadge type={STATUS_TYPE[visit.status]}>{STATUS_LABEL[visit.status]}</StatusBadge> : <Badge color="gray">Not in today&apos;s queue</Badge>}
        </span>
        {patient.id && <Button size="xs" variant="ghost" iconOnly label="Edit patient details" leftIcon={<Pencil size={16} />} onClick={() => setEdit(true)} />}
        {actions.length > 0 && (
          <div className="relative" ref={menuRef}>
            <Button size="xs" variant="ghost" iconOnly label="Visit actions" leftIcon={<MoreHorizontal size={18} />} onClick={() => setMenu((m) => !m)} aria-expanded={menu} />
            {menu && (
              <ul role="menu" className="absolute right-0 top-9 z-[var(--z-index-dropdown)] w-52 rounded-12 border border-border-tertiary bg-background-primary p-1 shadow-layered-md">
                {actions.map(([label, s]) => (
                  <li key={label}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        onStatus(s);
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
      {patient.id && edit && <EditPatient open onClose={() => setEdit(false)} patient={patient} onSaved={onPatient} />}
    </div>
  );
}

function EditPatient({ open, onClose, patient, onSaved }: { open: boolean; onClose: () => void; patient: Patient; onSaved: (p: Patient) => void }) {
  const { show } = useToast();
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
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return show({ status: "error", title: "Couldn't save", description: json.error });
    onSaved(json.patient);
    show({ status: "success", title: "Patient details saved" });
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Patient details"
      description={patient.patient_code ? `Patient ID ${patient.patient_code}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving}>{saving ? "Saving…" : "Save"}</Button>
        </>
      }
    >
      <div className="mt-2 flex flex-col gap-3">
        <TextInput label="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid grid-cols-[110px_1fr] items-center gap-3">
          <TextInput label="Age" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
          <SegmentedControl label="Sex" fullWidth value={f.gender} onChange={(v) => setF({ ...f, gender: v })} segments={[{ value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }]} />
        </div>
        <Select label="Blood group" value={f.blood_group} onChange={(e) => setF({ ...f, blood_group: e.target.value })} placeholder="Not known" options={BLOOD.map((b) => ({ value: b, label: b }))} />
        <TextInput label="Allergies" value={f.allergies} onChange={(e) => setF({ ...f, allergies: e.target.value })} placeholder="e.g. Penicillin, sulfa drugs" optional />
        <p className="text-body-3 text-text-secondary">Phone: {phoneLabel(patient.phone)}. To change the phone, ask the patient to update it in their account.</p>
      </div>
    </Modal>
  );
}
