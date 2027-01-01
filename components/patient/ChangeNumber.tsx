"use client";
// Change the number you sign in with (3.30–3.32).
import { useState } from "react";
import { Check, UserX } from "lucide-react";
import { Alert, Button, ButtonLink, PhoneInput } from "@/components/ds";
import { PhoneCode } from "@/components/auth/PhoneCode";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { useLang } from "@/components/i18n/LangProvider";
import { phoneText } from "@/lib/i18n";
import { ApiError, Back, say, send, Title, to, type Data } from "./shared";

export function ChangeNumber({ data, reload }: { data: Data; reload: () => void }) {
  const { t, lang } = useLang();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [taken, setTaken] = useState(false);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<{ now: string; old: string } | null>(null);
  const current = data.people.find((p) => p.self)?.phone ?? "";

  async function save(code?: string): Promise<boolean> {
    setBusy(true);
    setErr("");
    try {
      const j = await send("/api/auth/phone", "POST", { phone, password, lang, ...(code ? { code } : {}) });
      if (j.codeSent) { setAsking(true); return true; }
      setDone({ now: j.phone, old: current });
      reload();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === "taken") setTaken(true);
      else setErr(say(lang, (e as Error).message));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const again = () => {
    setTaken(false);
    setDone(null);
    setAsking(false);
    setPhone("");
    setPassword("");
  };

  if (taken) {
    return (
      <div className="flex max-w-sm flex-col items-start gap-5">
        <span className="grid size-10 place-items-center rounded-10 bg-background-tertiary text-icon-secondary" aria-hidden><UserX size={20} /></span>
        <Title sub={t(`Your number is still ${phoneText(current)}. Both accounts stay as they are.`, `আপনার নম্বর এখনো ${phoneText(current)}। দুটি অ্যাকাউন্টই আগের মতো আছে।`)}>{t("This number already has an account", "এই নম্বরে আগে থেকেই অ্যাকাউন্ট আছে")}</Title>
        <Button fullWidth onClick={again}>{t("Use a different number", "অন্য নম্বর দিন")}</Button>
      </div>
    );
  }
  if (done) {
    return (
      <div className="flex max-w-sm flex-col items-start gap-5">
        <span className="grid size-10 place-items-center rounded-10 bg-status-success-lighter text-status-success-base" aria-hidden><Check size={20} /></span>
        <Title sub={<>{t("Sign in with it from now on. New messages go there too.", "এখন থেকে এটি দিয়ে সাইন ইন করুন। নতুন মেসেজও এখানে যাবে।")}{data.smsOn && t(` We also told your old number, ${phoneText(done.old)}, about the change.`, ` পুরোনো নম্বর ${phoneText(done.old)}-এও জানানো হয়েছে।`)}</>}>{t(`Your number is now ${phoneText(done.now)}`, `আপনার নম্বর এখন ${phoneText(done.now)}`)}</Title>
        <ButtonLink className="w-full" href={to("account")}>{t("Back to your account", "অ্যাকাউন্টে ফিরুন")}</ButtonLink>
        <Button fullWidth variant="ghost" onClick={again}>{t("That number is wrong", "নম্বরটি ভুল হয়েছে")}</Button>
      </div>
    );
  }
  if (asking) {
    return <div className="max-w-sm"><PhoneCode phone={phone} button={t("Change number", "নম্বর বদলান")} busy={busy} error={err} onCode={(code) => save(code)} onAgain={() => save()} onChange={() => { setErr(""); setAsking(false); }} /></div>;
  }
  return (
    <form className="flex max-w-sm flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div>
        <Back href={to("account")}>{t("Account", "অ্যাকাউন্ট")}</Back>
        <div className="mt-2"><Title sub={t(`Your number is ${phoneText(current)}. Your bookings, visits and Patient ID stay the same.`, `আপনার নম্বর ${phoneText(current)}। বুকিং, ভিজিট ও রোগী আইডি একই থাকবে।`)}>{t("Change your number", "নম্বর বদলান")}</Title></div>
      </div>
      <PhoneInput label={t("New mobile number", "নতুন মোবাইল নম্বর")} value={phone} onChange={setPhone} hint={t("Check it carefully. You sign in with it, and our messages go there.", "ভালো করে দেখুন। এটি দিয়েই সাইন ইন করবেন, মেসেজও এখানে যাবে।")} />
      <PasswordInput label={t("Your password", "আপনার পাসওয়ার্ড")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      {err && <Alert status="error" title={err} live="assertive" />}
      <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!phone.trim() || !password}>{t("Change number", "নম্বর বদলান")}</Button>
    </form>
  );
}
