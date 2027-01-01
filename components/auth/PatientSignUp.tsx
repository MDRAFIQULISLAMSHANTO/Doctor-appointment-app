"use client";
// Create a patient account (3.2–3.4), and the same questions after Google.
// Booking never needs this, and a typed number never opens earlier visits.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, Checkbox, PhoneInput, SegmentedControl, TextInput } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { ApiError, say, send } from "@/components/patient/shared";
import { GoogleButton, Or, startGoogle, Steps } from "./parts";
import { PhoneCode } from "./PhoneCode";
import { PasswordInput } from "./PasswordInput";

type Form = { name: string; phone: string; age: string; gender: string; password: string; consent: boolean };

export function PatientSignUp({ next, google }: { next: string; google?: { name: string } }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [f, setF] = useState<Form>({ name: google?.name ?? "", phone: "", age: "", gender: "", password: "", consent: false });
  const [err, setErr] = useState<{ field: string | null; text: string; taken?: boolean } | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "google">("");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    if (err?.field === k) setErr(null);
  };
  const wrong = (field: string) => (err?.field === field && !err.taken ? err.text : undefined);
  const signIn = `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  function toStep2(e: React.FormEvent) {
    e.preventDefault();
    if (f.name.trim().length < 2) return setErr({ field: "name", text: say(lang, "Enter your full name.") });
    if (!/^(\+?880|0)?1[3-9]\d{8}$/.test(f.phone.replace(/[\s-]/g, ""))) return setErr({ field: "phone", text: say(lang, "Enter a mobile number, like 01712-345678.") });
    setErr(null);
    setStep(2);
  }

  /** False when it didn't go through (the reason is on screen). */
  async function save(e?: React.FormEvent, code?: string): Promise<boolean> {
    e?.preventDefault();
    setBusy("save");
    setErr(null);
    try {
      const made = await send(google ? "/api/auth/patient/complete-profile" : "/api/auth/patient/register", "POST", { ...f, lang, ...(code ? { code } : {}) });
      if (made.codeSent) {
        setBusy("");
        setStep(3);
        return true;
      }
      if (!google) {
        // The new account is ready; if signing in fails here, they sign in themselves.
        const res = await send("/api/auth/login", "POST", { identifier: f.phone, password: f.password, next }).catch(() => null);
        router.replace(res?.redirect ?? signIn);
      } else router.replace(next || "/patient");
      router.refresh();
      return true;
    } catch (x) {
      const a = x as ApiError;
      setErr({ field: a.field ?? null, text: say(lang, a.message), taken: a.code === "taken" });
      if (a.field === "phone" || a.field === "name") setStep(1);
      setBusy("");
      return false;
    }
  }

  if (step === 3) {
    return (
      <PhoneCode phone={f.phone} button={google ? t("Save and continue", "রেখে এগিয়ে যান") : t("Create account", "অ্যাকাউন্ট খুলুন")} busy={busy === "save"} error={err?.text}
        onCode={(code) => save(undefined, code)} onAgain={() => save()} onChange={() => { setErr(null); setStep(1); }} />
    );
  }
  if (step === 1) {
    return (
      <>
        <Steps step={1} />
        <h1 className="text-h2 font-semibold text-text-primary">{google ? t("Finish your account", "অ্যাকাউন্ট শেষ করুন") : t("Create a patient account", "রোগীর অ্যাকাউন্ট খুলুন")}</h1>
        <p className="mt-2 text-body-1 text-text-secondary">{t("See your bookings and prescriptions in one place. It's free.", "বুকিং ও প্রেসক্রিপশন এক জায়গায় দেখুন। বিনামূল্যে।")}</p>
        <form onSubmit={toStep2} noValidate className="mt-7 flex flex-col gap-4">
          <TextInput label={t("Full name", "পুরো নাম")} autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} hint={t("The name you give at the chamber.", "চেম্বারে যে নাম বলেন।")} error={wrong("name")} />
          <PhoneInput label={t("Mobile number", "মোবাইল নম্বর")} value={f.phone} onChange={(v) => set("phone", v)} hint={t("Check it carefully. You sign in with it, and our messages go there.", "ভালো করে দেখুন। এটি দিয়েই সাইন ইন করবেন, মেসেজও এখানে যাবে।")} error={wrong("phone")} />
          {err?.taken && (
            <Alert
              status="error"
              live="assertive"
              title={t("This number already has an account", "এই নম্বরে আগে থেকেই অ্যাকাউন্ট আছে")}
              description={<>{t("Is it yours?", "এটি কি আপনার?")} <Link href={signIn} className="font-medium text-text-brand underline">{t("Sign in", "সাইন ইন করুন")}</Link> {t("or", "অথবা")} <Link href={`/forgot-password?id=${encodeURIComponent(f.phone)}`} className="font-medium text-text-brand underline">{t("choose a new password", "নতুন পাসওয়ার্ড নিন")}</Link>.</>}
            />
          )}
          {err && err.field === "google" && <Alert status="error" title={err.text} live="assertive" />}
          <Button htmlType="submit" size="lg" fullWidth>{t("Next", "পরের ধাপ")}</Button>
          {!google && (
            <>
              <Or />
              <GoogleButton
                loading={busy === "google"}
                onClick={async () => {
                  setBusy("google");
                  if (await startGoogle(next)) return;
                  setBusy("");
                  setErr({ field: "google", text: t("Google isn't available right now. Use your mobile number.", "এখন Google দিয়ে হচ্ছে না। মোবাইল নম্বর ব্যবহার করুন।") });
                }}
              />
            </>
          )}
        </form>
        {!google && <p className="mt-8 text-body-1 text-text-secondary">{t("Have an account?", "অ্যাকাউন্ট আছে?")} <Link href={signIn} className="font-medium text-text-brand underline">{t("Sign in", "সাইন ইন")}</Link></p>}
      </>
    );
  }

  return (
    <>
      <Steps step={2} />
      <h1 className="text-h2 font-semibold text-text-primary">{t("Almost done", "প্রায় শেষ")}</h1>
      <form onSubmit={save} noValidate className="mt-7 flex flex-col gap-4">
        <TextInput label={t("Age", "বয়স")} inputMode="numeric" value={f.age} onChange={(e) => set("age", e.target.value.replace(/\D/g, "").slice(0, 3))} error={wrong("age")} />
        <div>
          <SegmentedControl label={t("Sex", "লিঙ্গ")} fullWidth value={f.gender} onChange={(v) => set("gender", v)} segments={[{ value: "female", label: t("Female", "নারী") }, { value: "male", label: t("Male", "পুরুষ") }, { value: "other", label: t("Other", "অন্যান্য") }]} />
          {wrong("gender") && <p role="alert" className="mt-1.5 text-body-3 text-status-error-dark">{wrong("gender")}</p>}
        </div>
        {!google && <PasswordInput label={t("Password", "পাসওয়ার্ড")} autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} hint={t("8 characters or more. You sign in with your number and this password.", "৮ বা তার বেশি অক্ষর। মোবাইল নম্বর ও এই পাসওয়ার্ড দিয়ে সাইন ইন করবেন।")} error={wrong("password")} />}
        <div>
          <Checkbox checked={f.consent} onChange={(e) => set("consent", e.target.checked)} label={t("Keep my health information in BookMyDoc", "আমার স্বাস্থ্যের তথ্য BookMyDoc-এ রাখুন")} description={t("Only you and the doctors you book can see it.", "শুধু আপনি ও আপনার বুক করা চিকিৎসক দেখতে পাবেন।")} />
          {wrong("consent") && <p role="alert" className="mt-1 text-body-3 text-status-error-dark">{wrong("consent")}</p>}
        </div>
        {err && !err.field && <Alert status="error" title={err.text} live="assertive" />}
        <Button htmlType="submit" size="lg" fullWidth loading={busy === "save"}>{google ? t("Save and continue", "রেখে এগিয়ে যান") : t("Create account", "অ্যাকাউন্ট খুলুন")}</Button>
        <Button variant="ghost" size="lg" fullWidth onClick={() => { setErr(null); setStep(1); }}>{t("Back", "ফিরে যান")}</Button>
      </form>
    </>
  );
}
