"use client";
// Forgot password in two steps: 1) email or phone → code sent;
// 2) code + new password on one screen → saved and signed in.
// Opening the link in the email instead lands on step "link" (new password only).
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheck, MessageSquareText } from "lucide-react";
import { Alert, Button, OTPInput, TextInput } from "@/components/ds";
import { authText } from "@/components/auth/messages";
import { useLang } from "@/components/i18n/LangProvider";
import { digits } from "@/lib/i18n";
import { PasswordInput } from "@/components/auth/PasswordInput";

type Step = "ask" | "code" | "link";
const RESEND_AFTER = 60;

export function ForgotForm({ smsCodes = false }: { smsCodes?: boolean }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<Step>(params.get("step") === "link" ? "link" : "ask");
  const [identifier, setIdentifier] = useState(params.get("id") ?? "");
  const [sms, setSms] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") === "link" ? t("That link has expired or was opened on another device. Send a code instead.", "লিংকের সময় শেষ, বা অন্য ডিভাইসে খোলা হয়েছে। কোড পাঠান।") : "");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, lang }) });
      const data = await res.json();
      if (!res.ok) {
        setError(authText(lang, data.error ?? "We couldn't send the code. Try again."));
      } else {
        setSentTo(data.sentTo ?? null);
        setSms(data.sms === true);
        setCode("");
        setStep("code");
        setWait(RESEND_AFTER);
      }
    } catch {
      setError(authText(lang, "Check your internet and try again."));
    }
    setBusy(false);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const body = step === "code" ? { identifier, code, password } : { password };
      const res = await fetch("/api/auth/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) {
        setError(authText(lang, data.error ?? "We couldn't save the password. Try again."));
        setBusy(false);
        return;
      }
      router.replace(data.redirect);
      router.refresh();
    } catch {
      setError(authText(lang, "Check your internet and try again."));
      setBusy(false);
    }
  }

  if (step === "ask") {
    return (
      <form onSubmit={sendCode} className="space-y-4" noValidate>
        {error && <Alert status="error" title={error} live="assertive" />}
        <TextInput
          label={t("Email or mobile number", "ইমেইল বা মোবাইল নম্বর")}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="you@email.com or 01712-345678"
          hint={smsCodes ? t("The code goes to the email on your account, or by SMS if there is none.", "আপনার অ্যাকাউন্টের ইমেইলে কোড যাবে, ইমেইল না থাকলে এসএমএসে।") : t("The code goes to the email on your account.", "আপনার অ্যাকাউন্টের ইমেইলে কোড যাবে।")}
        />
        <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!identifier.trim()}>
          {t("Send code", "কোড পাঠান")}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      {step === "code" && (
        <div className="flex items-start gap-3 rounded-16 bg-background-secondary p-4">
          {sms ? <MessageSquareText className="mt-0.5 shrink-0 text-icon-brand" size={20} aria-hidden /> : <MailCheck className="mt-0.5 shrink-0 text-icon-brand" size={20} aria-hidden />}
          <p className="text-body-2 text-text-secondary">
            {t("Code sent to", "কোড পাঠানো হয়েছে:")} <span className="font-medium text-text-primary">{sentTo ?? identifier}</span>{sms ? t(". It can take a minute.", "। এক মিনিট লাগতে পারে।") : t(". It can take a minute. Check spam too.", "। এক মিনিট লাগতে পারে। স্প্যামও দেখুন।")}
          </p>
        </div>
      )}
      {error && <Alert status="error" title={error} live="assertive" />}
      {step === "code" && <OTPInput value={code} onChange={setCode} autoFocus label={t("6-digit code", "৬ সংখ্যার কোড")} />}
      <PasswordInput
        label={t("New password", "নতুন পাসওয়ার্ড")}
        autoComplete="new-password"
        required
        autoFocus={step === "link"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint={t("8 characters or more. A short phrase is easy to remember.", "৮ বা তার বেশি অক্ষর। ছোট একটি বাক্য মনে রাখা সহজ।")}
      />
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={password.length < 8 || (step === "code" && code.length !== 6)}>
        {t("Save and sign in", "রেখে সাইন ইন করুন")}
      </Button>
      {step === "code" && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-label-3">
          <button type="button" className="rounded-4 font-medium text-text-brand hover:underline disabled:text-text-disabled disabled:no-underline" disabled={wait > 0 || busy} onClick={() => sendCode()}>
            {wait > 0 ? t(`Send a new code in ${wait}s`, `${digits(lang, wait)} সেকেন্ড পরে নতুন কোড`) : t("Send a new code", "নতুন কোড পাঠান")}
          </button>
          <button type="button" className="rounded-4 font-medium text-text-secondary hover:text-text-primary" onClick={() => { setStep("ask"); setError(""); }}>
            {t("Use a different email or number", "অন্য ইমেইল বা নম্বর দিন")}
          </button>
        </div>
      )}
    </form>
  );
}
