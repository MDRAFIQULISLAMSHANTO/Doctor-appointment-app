"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, TextInput } from "@/components/ds";

export function JoinForm({ token, phone, signedIn }: { token: string; phone: string; signedIn: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!signedIn && password !== again) { setError("The two passwords don't match."); return; }
    setBusy(true);
    const r = await fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: signedIn ? undefined : password }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(j.error || "Couldn't join. Try again."); return; }
    router.replace(j.redirect || "/desk");
    router.refresh();
  }

  return (
    <form onSubmit={join} className="flex flex-col gap-4">
      {error && <Alert status="error" title={error} />}
      {signedIn ? (
        <p className="text-body-1 text-text-secondary">You&apos;re signed in. Join with this account?</p>
      ) : (
        <>
          <TextInput label="Your phone" value={phone} readOnly hint="You'll sign in with this number." />
          <TextInput label="Make a password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters." />
          <TextInput label="Type it again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </>
      )}
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!signedIn && password.length < 8}>Open the desk</Button>
      {!signedIn && (
        <p className="text-body-2 text-text-secondary">
          Have a BookMyDoc account already? <Link href={`/login?next=${encodeURIComponent(`/join/${token}`)}`} className="font-medium text-text-brand hover:underline">Sign in first</Link>
        </p>
      )}
    </form>
  );
}
