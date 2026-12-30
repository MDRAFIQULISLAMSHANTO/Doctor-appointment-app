"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, TextInput } from "@/components/ds";
import { authText } from "@/components/auth/messages";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { useLang } from "@/components/i18n/LangProvider";

export function JoinForm({ token, phone, signedIn }: { token: string; phone: string; signedIn: boolean }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!signedIn && password !== again) { setError(t("The two passwords don't match.", "দুটি পাসওয়ার্ড মিলছে না।")); return; }
    setBusy(true);
    const r = await fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: signedIn ? undefined : password }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(authText(lang, j.error || "Something went wrong. Try again.")); return; }
    router.replace(j.redirect || "/desk");
    router.refresh();
  }

  return (
    <form onSubmit={join} className="flex flex-col gap-4">
      {error && <Alert status="error" title={error} />}
      {signedIn ? (
        <p className="text-body-1 text-text-secondary">{t("You're signed in. Join with this account?", "আপনি সাইন ইন করা আছেন। এই অ্যাকাউন্ট দিয়ে যোগ দেবেন?")}</p>
      ) : (
        <>
          <TextInput label={t("Your phone", "আপনার ফোন")} value={phone} readOnly hint={t("You'll sign in with this number.", "এই নম্বর দিয়ে সাইন ইন করবেন।")} />
          <PasswordInput label={t("Make a password", "পাসওয়ার্ড বানান")} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint={t("8 characters or more.", "৮ বা তার বেশি অক্ষর।")} />
          <PasswordInput label={t("Type it again", "আবার লিখুন")} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </>
      )}
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!signedIn && password.length < 8}>{t("Open the desk", "ডেস্ক খুলুন")}</Button>
      {!signedIn && (
        <p className="text-body-2 text-text-secondary">
          {t("Have a BookMyDoc account already?", "BookMyDoc অ্যাকাউন্ট আছে?")} <Link href={`/login?next=${encodeURIComponent(`/join/${token}`)}`} className="font-medium text-text-brand hover:underline">{t("Sign in first", "আগে সাইন ইন করুন")}</Link>
        </p>
      )}
    </form>
  );
}
