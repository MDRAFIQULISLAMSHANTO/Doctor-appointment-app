"use client";
// The shell remounts this form (new key) after each close, so it always starts empty.
// Walk-in in one step: phone first (finds a returning patient as you type),
// otherwise name + age + sex. Saves straight into today's queue and opens it.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserCheck } from "lucide-react";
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
  const [found, setFound] = useState<{ digits: string; patient: Patient | null }>({ digits: "", patient: null });
  const [useMatch, setUseMatch] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Returning patient? Look them up once the number is long enough.
  const digits = phone.replace(/\D/g, "");
  const match = found.digits === digits ? found.patient : null;
  useEffect(() => {
    if (digits.length < 10) return;
    const ctrl = new AbortController();
    fetch(`/api/doctor/search?q=${digits}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { patients: [] }))
      .then((j: { patients: Patient[] }) => {
        const p = j.patients.find((x) => x.phone.replace(/\D/g, "").endsWith(digits.slice(-10)));
        setFound({ digits, patient: p ?? null });
        setUseMatch(true);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [digits]);

  const existing = match && useMatch ? match : null;

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    const body: Record<string, unknown> = { date: isoDate(), time_slot: nowSlot(), problem };
    if (existing) body.patient_id = existing.id;
    else {
      if (phone.replace(/\D/g, "").length < 10) return setError("Enter the patient's phone number.");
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
        {match && (
          <button
            type="button"
            onClick={() => setUseMatch((v) => !v)}
            className={cx(
              "flex items-center gap-3 rounded-12 border px-3 py-2.5 text-left transition-colors",
              useMatch ? "border-border-brand bg-background-selected" : "border-border-tertiary hover:bg-background-hover",
            )}
            aria-pressed={useMatch}
          >
            <UserCheck size={20} className={useMatch ? "text-icon-brand" : "text-icon-secondary"} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-label-3 font-medium text-text-primary">{match.name}</span>
              <span className="block text-body-3 text-text-secondary">
                {[match.patient_code, ageSex(match)].filter(Boolean).join(" · ")} · returning patient
              </span>
            </span>
            <span className="text-label-4 text-text-brand">{useMatch ? "Selected" : "Use this"}</span>
          </button>
        )}
        {!existing && (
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
