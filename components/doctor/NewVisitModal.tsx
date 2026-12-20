"use client";
// The shell remounts this form (new key) after each close, so it always starts empty.
// Walk-in in one step: phone first. Everyone this clinic knows on that number
// is listed (families often share one phone), or add someone new on it with
// name + age + sex. Saves straight into today's queue and opens it.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserCheck, UserPlus } from "lucide-react";
import { Button, Modal, PhoneInput, SegmentedControl, TextInput, useToast } from "@/components/ds";
import { cx } from "@/lib/cx";
import { ageSex, isoDate, nowSlot } from "@/lib/doctor/format";
import type { Patient } from "@/lib/doctor/types";

export const VISITS_CHANGED = "doctor:visits-changed";

export function NewVisitModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { show } = useToast();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [problem, setProblem] = useState("");
  const [found, setFound] = useState<{ digits: string; patients: Patient[] }>({ digits: "", patients: [] });
  const [choice, setChoice] = useState<{ digits: string; id: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Who is already on this number? Look them up once it is long enough.
  const digits = phone.replace(/\D/g, "");
  const matches = found.digits === digits ? found.patients : [];
  useEffect(() => {
    if (digits.length < 10) return;
    const ctrl = new AbortController();
    fetch(`/api/doctor/search?q=${digits}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { patients: [] }))
      .then((j: { patients: Patient[] }) => {
        const last10 = digits.slice(-10);
        setFound({ digits, patients: j.patients.filter((x) => x.phone.replace(/\D/g, "").endsWith(last10)) });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [digits]);

  // One person on the number: picked for you. Several: pick who is visiting.
  const picked = choice?.digits === digits ? choice.id : matches.length === 1 ? matches[0].id : matches.length ? "" : "new";
  const existing = matches.find((m) => m.id === picked) ?? null;
  const addingNew = picked === "new";
  const pick = (id: string) => setChoice({ digits, id });

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    const body: Record<string, unknown> = { date: isoDate(), time_slot: nowSlot(), problem };
    if (existing) body.patient_id = existing.id;
    else {
      if (digits.length < 10) return setError("Enter the patient's phone number.");
      if (!addingNew) return setError("Pick who is visiting, or add someone new on this number.");
      if (!name.trim()) return setError("Enter the patient's name.");
      Object.assign(body, { phone, name, age: age || null, gender: gender || null });
    }
    setSaving(true);
    const res = await fetch("/api/doctor/visits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(json.error ?? "Couldn't add the visit. Try again.");
    window.dispatchEvent(new Event(VISITS_CHANGED));
    show({ status: "success", title: json.existing ? "Already in today's queue" : "Added to today's queue", description: json.visit?.patient?.name });
    onClose();
    router.push(`/doctor?visit=${json.visit.id}`);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="New visit"
      description="Walk-in patient. They join today's queue and open for consultation."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => submit()} loading={saving}>{saving ? "Adding…" : existing ? "Start visit" : "Add and open"}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="mt-2 flex flex-col gap-3">
        <PhoneInput label="Phone" value={phone} onChange={setPhone} autoFocus required />
        {matches.length > 0 && (
          <fieldset role="radiogroup" aria-label="Who is visiting" className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-label-4 text-text-secondary">On this number</legend>
            {matches.map((m) => (
              <PersonOption key={m.id} selected={picked === m.id} onClick={() => pick(m.id)} title={m.name} detail={[m.patient_code, ageSex(m)].filter(Boolean).join(" · ")} />
            ))}
            <PersonOption selected={addingNew} onClick={() => pick("new")} title="Someone new on this number" detail="A family member sharing this phone" isNew />
          </fieldset>
        )}
        {addingNew && (
          <>
            <TextInput label="Full name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="off" />
            <div className="grid grid-cols-[96px_1fr] items-center gap-3">
              <TextInput label="Age" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
              <div>
                <SegmentedControl
                  label="Sex"
                  fullWidth
                  value={gender}
                  onChange={setGender}
                  segments={[{ value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }]}
                />
              </div>
            </div>
          </>
        )}
        <TextInput label="Problem" value={problem} onChange={(e) => setProblem(e.target.value)} optional placeholder="e.g. Low back pain for 2 weeks" />
        {error && <p className="text-body-2 text-status-error-dark" role="alert">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function PersonOption({ selected, onClick, title, detail, isNew }: { selected: boolean; onClick: () => void; title: string; detail: string; isNew?: boolean }) {
  const Icon = isNew ? UserPlus : UserCheck;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cx(
        "flex items-center gap-3 rounded-12 border px-3 py-2.5 text-left transition-colors",
        selected ? "border-border-brand bg-background-selected" : "border-border-tertiary hover:bg-background-hover",
      )}
    >
      <Icon size={20} className={selected ? "text-icon-brand" : "text-icon-secondary"} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-label-3 font-medium text-text-primary">{title}</span>
        <span className="block truncate text-body-3 text-text-secondary">{detail}</span>
      </span>
      {selected && <span className="text-label-4 text-text-brand">Selected</span>}
    </button>
  );
}
