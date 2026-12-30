"use client";
// Create a practice: who you are, then how you sign in. Everything else
// (hours, fees, photo) is on the "Get ready for patients" list afterwards.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, PhoneInput, Select, TextInput } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { ApiError, say, send } from "@/components/patient/shared";
import { Steps } from "./parts";
import { PasswordInput } from "./PasswordInput";

const SPECIALTIES: [string, string][] = [
  ["Physical Medicine & Rehabilitation", "ফিজিক্যাল মেডিসিন ও রিহ্যাবিলিটেশন"], ["General Practice", "জেনারেল প্র্যাকটিস"], ["Medicine", "মেডিসিন"], ["Cardiology", "হৃদরোগ"], ["Dermatology", "চর্মরোগ"],
  ["Neurology", "স্নায়ুরোগ"], ["Orthopedics", "হাড় ও জোড়া"], ["Pediatrics", "শিশুরোগ"], ["Gynecology", "স্ত্রীরোগ ও প্রসূতি"], ["ENT", "নাক, কান, গলা"], ["Eye", "চক্ষু"], ["Psychiatry", "মানসিক রোগ"], ["Surgery", "সার্জারি"], ["Dentistry", "দন্তরোগ"],
];

export function DoctorSignUp() {
  const { t, lang } = useLang();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ name: "", specialty: "", other: "", hospital: "", address: "", phone: "", email: "", password: "" });
  const [err, setErr] = useState<{ field: string | null; text: string; taken?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (err?.field === k) setErr(null);
  };
  const wrong = (field: string) => (err?.field === field ? err.text : undefined);
  const specialty = f.specialty === "other" ? f.other.trim() : f.specialty;

  function toStep2(e: React.FormEvent) {
    e.preventDefault();
    if (f.name.trim().length < 2) return setErr({ field: "name", text: say(lang, "Enter your full name.") });
    if (!specialty) return setErr({ field: f.specialty === "other" ? "other" : "specialty", text: t("Choose your specialty.", "আপনার বিশেষত্ব বেছে নিন।") });
    if (f.phone.trim() && !/^(\+?880|0)?1[3-9]\d{8}$/.test(f.phone.replace(/[\s-]/g, ""))) return setErr({ field: "phone", text: say(lang, "Enter a mobile number, like 01712-345678.") });
    setErr(null);
    setStep(2);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErr({ field: "email", text: say(lang, "Enter a real email address, like name@gmail.com.") });
    setBusy(true);
    setErr(null);
    try {
      const d = f.phone.replace(/\D/g, "").replace(/^880/, "0").replace(/^(?=1)/, "0");
      await send("/api/auth/doctor/register", "POST", { name: f.name.trim(), specialty, hospital: f.hospital.trim(), address: f.address.trim(), phone: d, email: f.email.trim(), password: f.password });
      const res = await send("/api/auth/login", "POST", { identifier: f.email.trim(), password: f.password }).catch(() => null);
      router.replace(res?.redirect ?? "/login");
      router.refresh();
    } catch (x) {
      const a = x as ApiError;
      setErr({ field: a.field ?? null, text: a.code === "taken" ? t("This email already has an account.", "এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে।") : say(lang, a.message), taken: a.code === "taken" });
      setBusy(false);
    }
  }

  if (step === 1) {
    return (
      <>
        <Steps step={1} />
        <h1 className="text-h2 font-semibold text-text-primary">{t("Create your practice", "আপনার প্র্যাকটিস খুলুন")}</h1>
        <p className="mt-2 text-body-1 text-text-secondary">{t("Your own booking page, live queue and prescriptions. Free to start.", "নিজের বুকিং পেজ, লাইভ সিরিয়াল ও প্রেসক্রিপশন। শুরু করতে খরচ নেই।")}</p>
        <form onSubmit={toStep2} noValidate className="mt-7 flex flex-col gap-4">
          <TextInput label={t("Your name", "আপনার নাম")} autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} hint={t("As patients know you, like Dr. Farhana Karim.", "রোগীরা যে নামে চেনেন, যেমন ডা. ফারহানা করিম।")} error={wrong("name")} />
          <Select label={t("Specialty", "বিশেষত্ব")} value={f.specialty} onChange={(e) => set("specialty", e.target.value)} placeholder={t("Choose", "বেছে নিন")} error={wrong("specialty")} options={[...SPECIALTIES.map(([v, bn]) => ({ value: v, label: t(v, bn) })), { value: "other", label: t("Other", "অন্যান্য") }]} />
          {f.specialty === "other" && <TextInput label={t("Write your specialty", "আপনার বিশেষত্ব লিখুন")} value={f.other} onChange={(e) => set("other", e.target.value)} error={wrong("other")} />}
          <TextInput label={t("Chamber or hospital", "চেম্বার বা হাসপাতাল")} optional value={f.hospital} onChange={(e) => set("hospital", e.target.value)} autoComplete="organization" />
          <TextInput label={t("Address", "ঠিকানা")} optional value={f.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" />
          <PhoneInput label={t("Chamber phone (optional)", "চেম্বারের ফোন (ঐচ্ছিক)")} value={f.phone} onChange={(v) => set("phone", v)} hint={t("Patients see this number on your page.", "রোগীরা আপনার পেজে এই নম্বর দেখবেন।")} error={wrong("phone")} />
          <Button htmlType="submit" size="lg" fullWidth>{t("Next", "পরের ধাপ")}</Button>
        </form>
        <p className="mt-8 text-body-1 text-text-secondary">{t("Have an account?", "অ্যাকাউন্ট আছে?")} <Link href="/login" className="font-medium text-text-brand underline">{t("Sign in", "সাইন ইন")}</Link></p>
      </>
    );
  }
  return (
    <>
      <Steps step={2} />
      <h1 className="text-h2 font-semibold text-text-primary">{t("How you sign in", "যেভাবে সাইন ইন করবেন")}</h1>
      <form onSubmit={save} noValidate className="mt-7 flex flex-col gap-4">
        <TextInput label={t("Email", "ইমেইল")} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} hint={t("Codes for a new password come here. Patients don't see it.", "নতুন পাসওয়ার্ডের কোড এখানে আসবে। রোগীরা এটি দেখেন না।")} error={wrong("email")} />
        <PasswordInput label={t("Password", "পাসওয়ার্ড")} autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} hint={t("8 characters or more.", "৮ বা তার বেশি অক্ষর।")} error={wrong("password")} />
        {err?.taken && <p className="text-body-2 text-text-secondary"><Link href="/login" className="font-medium text-text-brand underline">{t("Sign in instead", "সাইন ইন করুন")}</Link></p>}
        {err && !err.field && <Alert status="error" title={err.text} live="assertive" />}
        <Button htmlType="submit" size="lg" fullWidth loading={busy}>{t("Create my practice", "প্র্যাকটিস খুলুন")}</Button>
        <Button variant="ghost" size="lg" fullWidth onClick={() => { setErr(null); setStep(1); }}>{t("Back", "ফিরে যান")}</Button>
      </form>
    </>
  );
}
