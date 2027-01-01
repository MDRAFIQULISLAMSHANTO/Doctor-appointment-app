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
import { change } from "@/lib/offline/store";
import { goTo } from "./workspace/goTo";
import { deskError } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { ageSexLabel } from "@/lib/i18n";
import type { Patient } from "@/lib/doctor/types";

export const VISITS_CHANGED = "doctor:visits-changed";

export function NewVisitModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { show } = useToast();
  const { t, lang } = useLang();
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
    const body: Record<string, unknown> = { problem };
    if (existing) body.patient_id = existing.id;
    else {
      if (!/^(88)?01[3-9]\d{8}$/.test(digits)) return setError(t("Enter the patient's mobile number, like 01XXXXXXXXX.", "রোগীর মোবাইল নম্বর লিখুন, যেমন 01XXXXXXXXX।"));
      if (!addingNew) return setError(t("Pick who is visiting, or add someone new on this number.", "কে এসেছেন বেছে নিন, বা এই নম্বরে নতুন কাউকে যোগ করুন।"));
      if (!name.trim()) return setError(t("Enter the patient's name.", "রোগীর নাম লিখুন।"));
      Object.assign(body, { phone, name, age: age || null, gender: gender || null });
    }
    setSaving(true);
    const { ok, json } = await change("desk", { action: "walk-in", ...body }, { name: existing?.name ?? name.trim() });
    setSaving(false);
    if (!ok) return setError(deskError(lang, json.error));
    window.dispatchEvent(new Event(VISITS_CHANGED));
    show({ status: "success", title: json.existing ? t("Already in today's queue", "আগে থেকেই আজকের তালিকায় আছেন") : t("Added to today's queue", "আজকের তালিকায় যোগ হয়েছে"), description: [json.name, json.queued && t("Saved on this device.", "এই ডিভাইসে রাখা হয়েছে।")].filter(Boolean).join(". ") });
    onClose();
    if (window.location.pathname === "/doctor") goTo(`/doctor?visit=${json.id}`);
    else if (json.queued) window.location.href = `/doctor?visit=${json.id}`;
    else router.push(`/doctor?visit=${json.id}`);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={t("New visit", "নতুন ভিজিট")}
      description={t("Walk-in patient. They join today's queue and open for consultation.", "সরাসরি আসা রোগী। তালিকায় যোগ হয়ে সাথে সাথে খুলবে।")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("Back", "ফিরে যান")}</Button>
          <Button onClick={() => submit()} loading={saving}>{existing ? t("Start visit", "ভিজিট শুরু করুন") : t("Add and open", "যোগ করে খুলুন")}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="mt-2 flex flex-col gap-3">
        <PhoneInput label={t("Phone", "ফোন")} value={phone} onChange={setPhone} autoFocus required />
        {matches.length > 0 && (
          <fieldset role="radiogroup" aria-label={t("Who is visiting", "কে এসেছেন")} className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-label-4 text-text-secondary">{t("On this number", "এই নম্বরে")}</legend>
            {matches.map((m) => (
              <PersonOption key={m.id} selected={picked === m.id} onClick={() => pick(m.id)} title={m.name} detail={[m.patient_code, ageSexLabel(lang, m.age, m.gender)].filter(Boolean).join(" · ")} />
            ))}
            <PersonOption selected={addingNew} onClick={() => pick("new")} title={t("Someone new on this number", "এই নম্বরে নতুন কেউ")} detail={t("A family member sharing this phone", "একই ফোন ব্যবহার করা পরিবারের কেউ")} isNew />
          </fieldset>
        )}
        {addingNew && (
          <>
            <TextInput label={t("Full name", "পুরো নাম")} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="off" />
            <div className="grid grid-cols-[96px_1fr] items-center gap-3">
              <TextInput label={t("Age", "বয়স")} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
              <div>
                <SegmentedControl
                  label={t("Sex", "লিঙ্গ")}
                  fullWidth
                  value={gender}
                  onChange={setGender}
                  segments={[{ value: "male", label: t("Male", "পুরুষ") }, { value: "female", label: t("Female", "নারী") }, { value: "other", label: t("Other", "অন্যান্য") }]}
                />
              </div>
            </div>
          </>
        )}
        <TextInput label={t("Problem", "সমস্যা")} value={problem} onChange={(e) => setProblem(e.target.value)} optional placeholder={t("e.g. Low back pain for 2 weeks", "যেমন ২ সপ্তাহ ধরে কোমর ব্যথা")} />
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
      {selected && <span className="text-label-4 text-text-brand">✓</span>}
    </button>
  );
}
