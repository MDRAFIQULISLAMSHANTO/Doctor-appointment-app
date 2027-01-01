"use client";
// Add someone: a walk-in who is here now, or a booking for someone on the
// phone. Number first, so people this clinic knows are picked, not typed again.
import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Modal, PhoneInput, SegmentedControl, Select, TextArea, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { addDays, isoDate } from "@/lib/doctor/format";
import { ageSexLabel, digits as bn, longDate, taka, time } from "@/lib/i18n";
import { useOffline } from "@/lib/offline/store";
import { deskError, deskPost, type DeskFee } from "./shared";
import { SlotPicker } from "./SlotPicker";

type Known = { id: string; name: string; code: string | null; age: number | null; gender: string | null };

export function AddPatient({ mode, fees, onClose, onDone }: { mode: "walk-in" | "book"; fees: DeskFee[]; onClose: () => void; onDone: (id?: string) => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [phone, setPhone] = useState("");
  const [noPhone, setNoPhone] = useState(false);
  const [found, setFound] = useState<{ digits: string; people: Known[] }>({ digits: "", people: [] });
  const [choice, setChoice] = useState<{ digits: string; id: string } | null>(null);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [service, setService] = useState(fees[0]?.id ?? "");
  const [problem, setProblem] = useState("");
  const [keep, setKeep] = useState(true);
  const [urgent, setUrgent] = useState(false);
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(addDays(isoDate(), 1));
  const [slot, setSlot] = useState("");
  const { online } = useOffline();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const digits = phone.replace(/\D/g, "").replace(/^880/, "0");
  const complete = /^01[3-9]\d{8}$/.test(digits);
  useEffect(() => {
    if (!complete || noPhone) return;
    const ctrl = new AbortController();
    fetch(`/api/desk?phone=${digits}`, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { people: [] }))
      .then((j) => setFound({ digits, people: j.people ?? [] }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [digits, complete, noPhone]);

  const people = !noPhone && found.digits === digits ? found.people : [];
  const picked = choice?.digits === digits ? choice.id : people.length === 1 ? people[0].id : people.length ? "" : "new";
  const isNew = noPhone || picked === "new";
  const fee = fees.find((f) => f.id === service);

  function person() {
    if (!noPhone && !complete) { setError(t("Enter the patient's mobile number, like 01XXXXXXXXX.", "রোগীর মোবাইল নম্বর লিখুন, যেমন 01XXXXXXXXX।")); return null; }
    if (!isNew && !picked) { setError(t("Choose who is coming.", "কে আসছেন বেছে নিন।")); return null; }
    if (isNew && !name.trim()) { setError(t("Enter the patient's name.", "রোগীর নাম লিখুন।")); return null; }
    setError("");
    return isNew ? { name, age, gender: gender || null, ...(noPhone ? { no_phone: true } : { phone: digits }) } : { patient_id: picked };
  }

  async function save() {
    const who = person();
    if (!who) return;
    if (mode === "book" && step === 1) return setStep(2);
    setBusy(true);
    const r = await deskPost({ action: mode, ...who, service_id: service || undefined, problem, keep_health: keep, emergency: urgent, ...(mode === "book" ? { date, time_slot: slot } : {}) }, { name: isNew ? name.trim() : people.find((p) => p.id === picked)?.name ?? "" });
    setBusy(false);
    if (!r.ok) { setError(deskError(lang, r.json.error)); return; }
    if (r.json.existing) { setError(deskError(lang, `${r.json.name} is already on today's list.`)); return; }
    if (r.json.queued) {
      show({ status: "success", title: mode === "book" ? t("Request saved on this device", "অনুরোধ এই ডিভাইসে রাখা হয়েছে") : t(`${r.json.name} is waiting`, `${r.json.name} অপেক্ষায় আছেন`), description: mode === "book" ? t("It's booked when you're back online, if the time is still free.", "ইন্টারনেট ফিরলে সময় খালি থাকলে বুক হবে।") : t("Saved on this device.", "এই ডিভাইসে রাখা হয়েছে।") });
      onDone();
      return;
    }
    const serial = r.json.serial ? bn(lang, String(r.json.serial)) : "";
    show({
      status: "success",
      title: mode === "book" ? t(`${r.json.name} is booked`, `${r.json.name}-এর বুকিং হয়েছে`) : t(`${r.json.name} is waiting`, `${r.json.name} অপেক্ষায় আছেন`),
      description: mode === "book" ? `${longDate(lang, date)}, ${time(lang, slot)}, ${t("serial", "সিরিয়াল")} ${serial}` : `${t("Serial", "সিরিয়াল")} ${serial}`,
    });
    onDone(typeof r.json.id === "string" ? r.json.id : undefined);
  }

  const timing = mode === "book" && step === 2;
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={mode === "book" ? (timing ? t("Choose a time", "সময় বেছে নিন") : online ? t("Book for a caller", "ফোনে বুকিং নিন") : t("Save a booking request", "বুকিং অনুরোধ রাখুন")) : t("Add a walk-in", "সরাসরি আসা রোগী যোগ করুন")}
      description={mode === "book" ? undefined : t("They join the list as waiting.", "তারা তালিকায় অপেক্ষায় থাকবেন।")}
      footer={
        <>
          <Button variant="secondary" onClick={() => (timing ? setStep(1) : onClose())}>{t("Back", "ফিরে যান")}</Button>
          <Button loading={busy} disabled={timing && !slot} onClick={save}>
            {mode === "book" ? (timing ? (online ? t("Book", "বুক করুন") : t("Save request", "অনুরোধ রাখুন")) : t("Choose a time", "সময় বেছে নিন")) : t("Add to list", "তালিকায় যোগ করুন")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-1">
        {mode === "book" && !online && <Alert status="warning" title={t("Not booked until you're back online", "ইন্টারনেট না ফেরা পর্যন্ত বুক হবে না")} description={t("Someone may take this time first. Tell the caller you'll confirm.", "আগে অন্য কেউ সময়টি নিতে পারেন। ফোনে বলুন, পরে নিশ্চিত করবেন।")} />}
        {timing ? (
          <SlotPicker date={date} onDate={setDate} value={slot} onPick={setSlot} />
        ) : (
          <>
            {!noPhone && <PhoneInput label={t("Mobile number", "মোবাইল নম্বর")} value={phone} onChange={setPhone} autoFocus />}
            {mode === "walk-in" && (
              <Checkbox checked={noPhone} onChange={(e) => setNoPhone(e.target.checked)} label={t("They don't have a phone", "তাঁর ফোন নেই")} />
            )}
            {people.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-label-3 font-medium text-text-primary">{t("Who is coming?", "কে আসছেন?")}</legend>
                {[...people.map((p) => ({ id: p.id, title: p.name, sub: [ageSexLabel(lang, p.age, p.gender), p.code].filter(Boolean).join(" · ") })), { id: "new", title: t("Someone else on this number", "এই নম্বরের অন্য কেউ"), sub: "" }].map((o) => (
                  <button key={o.id} type="button" aria-pressed={picked === o.id} onClick={() => setChoice({ digits, id: o.id })}
                    className={cx("flex min-h-12 items-center justify-between gap-3 rounded-12 border px-4 py-2 text-left", picked === o.id ? "border-border-brand bg-background-selected" : "border-border-secondary hover:bg-background-hover")}>
                    <span className="text-label-2 font-medium text-text-primary">{o.title}</span>
                    <span className="text-body-3 text-text-secondary">{o.sub}</span>
                  </button>
                ))}
              </fieldset>
            )}
            {isNew && (noPhone || complete) && (
              <>
                <TextInput label={t("Full name", "পুরো নাম")} value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} autoComplete="off" />
                <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                  <TextInput label={t("Age", "বয়স")} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
                  <SegmentedControl label={t("Sex", "লিঙ্গ")} fullWidth value={gender} onChange={setGender}
                    segments={[{ value: "female", label: t("Female", "নারী") }, { value: "male", label: t("Male", "পুরুষ") }, { value: "other", label: t("Other", "অন্যান্য") }]} />
                </div>
              </>
            )}
            {fees.length > 0 && (
              <Select label={t("Service", "সেবা")} value={service} onChange={(e) => setService(e.target.value)}
                options={fees.map((f) => ({ value: f.id, label: f.fee !== null ? `${f.name} · ${taka(lang, f.fee, { free: true })}` : f.name }))} />
            )}
            <TextArea label={t("Problem", "সমস্যা")} optional rows={2} value={problem} onChange={(e) => setProblem(e.target.value.slice(0, 2000))} hint={t("Only the doctor sees this.", "শুধু চিকিৎসক এটি দেখবেন।")} />
            {problem.trim() && (
              <Checkbox checked={keep} onChange={(e) => setKeep(e.target.checked)} label={t("The patient agrees to keep this in BookMyDoc", "রোগী এটি BookMyDoc-এ রাখতে রাজি")} />
            )}
            {mode === "walk-in" && <Checkbox checked={urgent} onChange={(e) => setUrgent(e.target.checked)} label={t("Emergency, see them next", "জরুরি, এর পরেই দেখাবেন")} />}
            {fee?.fee != null && mode === "book" && <p className="text-body-3 text-text-secondary">{t(`Fee ${taka(lang, fee.fee, { free: true })}, paid at the chamber.`, `ফি ${taka(lang, fee.fee, { free: true })}, চেম্বারে দেবেন।`)}</p>}
          </>
        )}
        {error && <p role="alert" className="text-body-2 text-status-error-base">{error}</p>}
      </div>
    </Modal>
  );
}
