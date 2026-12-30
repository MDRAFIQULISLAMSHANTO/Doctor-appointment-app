"use client";
// Settings → "Leave BookMyDoc for good", and the note a doctor who left sees,
// with the way back.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner, Button, Card, Modal, Select, TextArea, useToast } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { useLang } from "@/components/i18n/LangProvider";
import { dateText } from "@/lib/doctor/format";
import { digits } from "@/lib/i18n";
import { useDoctor } from "../DoctorContext";

export function LeftBanner() {
  const { doctor } = useDoctor();
  const { t, lang } = useLang();
  const { show } = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!doctor.left_at) return null;

  async function back() {
    setBusy(true);
    const r = await fetch("/api/doctor/leave", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return show({ status: "error", title: t("Couldn't open your page again. Try again.", "পেজ আবার খোলা যায়নি। আবার চেষ্টা করুন।") });
    show({ status: "success", title: t("Welcome back. Your page is on.", "আবার স্বাগতম। আপনার পেজ চালু হয়েছে।") });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <Banner
        className="rounded-12"
        status="warning"
        title={t(`You left BookMyDoc on ${dateText(lang, doctor.left_at)}`, `আপনি ${dateText(lang, doctor.left_at)} তারিখে BookMyDoc ছেড়েছেন`)}
        description={t("Your page is off and takes no bookings. Your patients' records are still here to read and print.", "আপনার পেজ বন্ধ, বুকিং নেওয়া হচ্ছে না। রোগীদের রেকর্ড এখনও এখানে দেখা ও প্রিন্ট করা যাবে।")}
      />
      <div><Button size="sm" onClick={back} loading={busy}>{t("Come back and open my page", "ফিরে এসে পেজ চালু করুন")}</Button></div>
    </div>
  );
}

export function Leave() {
  const { doctor } = useDoctor();
  const { t, lang } = useLang();
  const { show } = useToast();
  const router = useRouter();
  const [coming, setComing] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (doctor.left_at || !doctor.full) return null;

  async function start() {
    setChecking(true);
    const r = await fetch("/api/doctor/leave").catch(() => null);
    const j = await r?.json().catch(() => null);
    setChecking(false);
    if (!r?.ok || typeof j?.coming !== "number") return show({ status: "error", title: t("Couldn't check your bookings. Try again.", "বুকিং দেখা যায়নি। আবার চেষ্টা করুন।") });
    setError("");
    setPassword("");
    setComing(j.coming);
  }

  async function leave() {
    setBusy(true);
    setError("");
    const r = await fetch("/api/doctor/leave", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason, note, password, expect: coming ?? 0 }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (r?.status === 409) {
      setComing(j.coming);
      return setError(t("More patients have booked since you opened this. Check the number and try again.", "এর মধ্যে আরও রোগী বুক করেছেন। সংখ্যা দেখে আবার চেষ্টা করুন।"));
    }
    if (!r?.ok) {
      const wrong = j?.error === "Your password isn't right.";
      return setError(wrong ? t("Your password isn't right.", "পাসওয়ার্ড ঠিক নয়।") : t(j?.error ?? "Couldn't do that. Try again.", "করা যায়নি। আবার চেষ্টা করুন।"));
    }
    setComing(null);
    show({ status: "success", title: t("Your page is off", "আপনার পেজ বন্ধ হয়েছে"), description: j.cancelled ? t(`${j.cancelled} booking${j.cancelled === 1 ? " was" : "s were"} cancelled.`, `${digits(lang, j.cancelled)}টি বুকিং বাতিল হয়েছে।`) : undefined });
    router.refresh();
    window.scrollTo({ top: 0 });
  }

  const reasons = [
    { value: "not-practising", label: t("I'm not seeing patients any more", "আমি আর রোগী দেখছি না") },
    { value: "other-app", label: t("I use something else", "অন্য কিছু ব্যবহার করি") },
    { value: "too-costly", label: t("It costs too much", "খরচ বেশি") },
    { value: "too-hard", label: t("It's hard to use", "চালানো কঠিন") },
    { value: "other", label: t("Another reason", "অন্য কারণ") },
  ];

  return (
    <div id="leave" className="scroll-mt-20">
      <Card title={t("Leave BookMyDoc for good", "BookMyDoc একেবারে ছাড়ুন")} description={t("Your page goes off and bookings stop. To stop only for a while, pause bookings in My page.", "আপনার পেজ ও বুকিং বন্ধ হবে। কিছুদিনের জন্য হলে “আমার পেজ” থেকে বুকিং থামান।")}>
        <div className="mt-4"><Button variant="secondary" size="sm" onClick={start} loading={checking}>{t("Leave BookMyDoc", "BookMyDoc ছাড়ুন")}</Button></div>
      </Card>
      <Modal
        open={coming !== null}
        onClose={() => setComing(null)}
        type="destructive"
        title={t("Leave BookMyDoc for good?", "BookMyDoc একেবারে ছাড়বেন?")}
        description={
          coming
            ? t(`${coming} booking${coming === 1 ? "" : "s"} still to come will be cancelled, and we tell those patients to call your chamber.`, `সামনের ${digits(lang, coming)}টি বুকিং বাতিল হবে, আর রোগীদের চেম্বারে কল করতে বলা হবে।`)
            : t("You have no bookings to come.", "সামনে কোনো বুকিং নেই।")
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setComing(null)}>{t("Stay", "থাকুন")}</Button>
            <Button variant="destructive" onClick={leave} loading={busy} disabled={!reason || !password}>{t("Leave and close my page", "ছেড়ে পেজ বন্ধ করুন")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body-2 text-text-secondary">
            <li>{t("Your page and booking link stop working.", "আপনার পেজ ও বুকিং লিংক কাজ করবে না।")}</li>
            <li>{t("Your assistants can't open the desk.", "সহকারীরা ডেস্ক খুলতে পারবেন না।")}</li>
            <li>{t("Prescriptions and patient records stay. You can still sign in to read and print them.", "প্রেসক্রিপশন ও রোগীর রেকর্ড থাকবে। সাইন ইন করে দেখা ও প্রিন্ট করা যাবে।")}</li>
          </ul>
          <Select label={t("Why are you leaving?", "কেন ছাড়ছেন?")} value={reason} onChange={(e) => setReason(e.target.value)} options={reasons} placeholder={t("Choose one", "একটি বেছে নিন")} />
          <TextArea label={t("Anything we should know", "আমাদের কিছু বলার থাকলে")} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
          <PasswordInput label={t("Your password", "আপনার পাসওয়ার্ড")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          {error && <p className="text-body-2 text-status-error-dark" role="alert">{error}</p>}
        </div>
      </Modal>
    </div>
  );
}
