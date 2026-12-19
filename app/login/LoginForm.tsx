"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, TextInput } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [identifier, setIdentifier] = useState(params.get("id") ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") === "google" ? "Google sign-in didn't finish. Try again, or use your email or phone." : "");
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
        setError(data.error ?? "Sign-in failed. Try again.");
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

  async function google() {
    setGoogleBusy(true);
    const supabase = createClient();
    const back = `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: back } });
    if (err) {
      setError("Google sign-in isn't available right now. Use your email or phone.");
      setGoogleBusy(false);
    }
  }

  const forgotHref = `/forgot-password${identifier ? `?id=${encodeURIComponent(identifier)}` : ""}`;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert status="error" title={error} live="assertive" />}
      <TextInput
        label="Email or phone"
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
        label="Password"
        name="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <div className="flex justify-end">
        <Link href={forgotHref} className="rounded-4 text-label-3 font-medium text-text-brand hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!identifier || !password}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <div className="flex items-center gap-3 py-1 text-body-3 text-text-tertiary" aria-hidden>
        <span className="h-px flex-1 bg-border-tertiary" />
        or
        <span className="h-px flex-1 bg-border-tertiary" />
      </div>
      <Button variant="secondary" size="lg" fullWidth onClick={google} loading={googleBusy} leftIcon={<GoogleMark />}>
        Continue with Google
      </Button>
    </form>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
