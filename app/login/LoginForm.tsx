"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, TextInput } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { GoogleButton, Or, startGoogle } from "@/components/auth/parts";
import { authText } from "@/components/auth/messages";
import { useLang } from "@/components/i18n/LangProvider";

export function LoginForm() {
  const { t, lang } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [identifier, setIdentifier] = useState(params.get("id") ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") === "google" ? t("Google sign-in didn't finish. Try again, or use your email or phone.", "Google সাইন ইন শেষ হয়নি। আবার চেষ্টা করুন, বা ইমেইল বা মোবাইল নম্বর ব্যবহার করুন।") : "");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(authText(lang, data.error ?? "Something went wrong. Try again."));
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

  async function google() {
    setGoogleBusy(true);
    if (await startGoogle(next)) return;
    setError(t("Google sign-in isn't available right now. Use your email or phone.", "এখন Google দিয়ে সাইন ইন হচ্ছে না। ইমেইল বা মোবাইল নম্বর ব্যবহার করুন।"));
    setGoogleBusy(false);
  }

  const forgotHref = `/forgot-password${identifier ? `?id=${encodeURIComponent(identifier)}` : ""}`;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert status="error" title={error} live="assertive" />}
      <TextInput
        label={t("Email or mobile number", "ইমেইল বা মোবাইল নম্বর")}
        name="username"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        autoFocus
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
        placeholder="you@email.com or 01712-345678"
      />
      <PasswordInput
        label={t("Password", "পাসওয়ার্ড")}
        name="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <div className="flex justify-end">
        <Link href={forgotHref} className="rounded-4 text-label-3 font-medium text-text-brand hover:underline">
          {t("Forgot your password?", "পাসওয়ার্ড ভুলে গেছেন?")}
        </Link>
      </div>
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!identifier || !password}>
        {t("Sign in", "সাইন ইন")}
      </Button>
      <Or />
      <GoogleButton onClick={google} loading={googleBusy} />
    </form>
  );
}
