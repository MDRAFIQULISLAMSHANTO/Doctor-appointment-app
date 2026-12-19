"use client";
// Forgot password in two steps: 1) email or phone → code sent;
// 2) code + new password on one screen → saved and signed in.
// Opening the link in the email instead lands on step "link" (new password only).
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheck } from "lucide-react";
import { Alert, Button, OTPInput, TextInput } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";

type Step = "ask" | "code" | "link";
const RESEND_AFTER = 60;

export function ForgotForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<Step>(params.get("step") === "link" ? "link" : "ask");
  const [identifier, setIdentifier] = useState(params.get("id") ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") === "link" ? "That reset link has expired or was opened on another device. Send a code instead." : "");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier }) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "We couldn't send the code. Try again.");
      } else {
        setSentTo(data.sentTo ?? null);
        setCode("");
        setStep("code");
        setWait(RESEND_AFTER);
      }
    } catch {
      setError("No connection. Check your internet and try again.");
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
        setError(data.error ?? "We couldn't save the password. Try again.");
        setBusy(false);
        return;
      }
      router.replace(data.redirect);
      router.refresh();
    } catch {
      setError("No connection. Check your internet and try again.");
      setBusy(false);
    }
  }

  if (step === "ask") {
    return (
      <form onSubmit={sendCode} className="space-y-4" noValidate>
        {error && <Alert status="error" title={error} live="assertive" />}
        <TextInput
          label="Email or phone"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="you@email.com or 01712-345678"
          hint="The code goes to the email on your account."
        />
        <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!identifier.trim()}>
          {busy ? "Sending…" : "Send code"}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      {step === "code" && (
        <div className="flex items-start gap-3 rounded-16 bg-background-secondary p-4">
          <MailCheck className="mt-0.5 shrink-0 text-icon-brand" size={20} aria-hidden />
          <p className="text-body-2 text-text-secondary">
            Code sent to <span className="font-medium text-text-primary">{sentTo ?? identifier}</span>. It can take a minute; check spam too.
          </p>
        </div>
      )}
      {error && <Alert status="error" title={error} live="assertive" />}
      {step === "code" && <OTPInput value={code} onChange={setCode} autoFocus label="6-digit code" />}
      <PasswordInput
        label="New password"
        autoComplete="new-password"
        required
        autoFocus={step === "link"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint="At least 8 characters. A short phrase is easy to remember."
      />
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={password.length < 8 || (step === "code" && code.length !== 6)}>
        {busy ? "Saving…" : "Save and sign in"}
      </Button>
      {step === "code" && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-label-3">
          <button type="button" className="rounded-4 font-medium text-text-brand hover:underline disabled:text-text-disabled disabled:no-underline" disabled={wait > 0 || busy} onClick={() => sendCode()}>
            {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
          <button type="button" className="rounded-4 font-medium text-text-secondary hover:text-text-primary" onClick={() => { setStep("ask"); setError(""); }}>
            Use a different email or phone
          </button>
        </div>
      )}
    </form>
  );
}
