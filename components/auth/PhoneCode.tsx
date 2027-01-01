"use client";
// Enter the code that was texted to a number. Used wherever a number has to be
// proven: sign-up, changing the number, booking without an account.
import { useEffect, useState, type ReactNode } from "react";
import { MessageSquareText } from "lucide-react";
import { Alert, Button, OTPInput } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { digits, phoneText } from "@/lib/i18n";

const AGAIN_AFTER = 60;

export function PhoneCode({ phone, title, button, error, busy, onCode, onAgain, onChange, changeLabel }: {
  phone: string; title?: ReactNode; button: string; error?: string; busy: boolean;
  /** The typed code. Resolve false when it was wrong, to clear the boxes. */
  onCode: (code: string) => Promise<boolean>;
  /** Sends a new code; resolve true when it went out. */
  onAgain: () => Promise<boolean>;
  onChange: () => void; changeLabel?: string;
}) {
  const { t, lang } = useLang();
  const [code, setCode] = useState("");
  const [tries, setTries] = useState(0);
  const [wait, setWait] = useState(AGAIN_AFTER);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const clear = () => { setCode(""); setTries((n) => n + 1); };
  return (
    <>
      <h1 className="text-h2 font-semibold text-text-primary">{title ?? t("Check your messages", "আপনার মেসেজ দেখুন")}</h1>
      <form noValidate className="mt-7 flex flex-col gap-5" onSubmit={async (e) => { e.preventDefault(); if (code.length === 6 && !(await onCode(code))) clear(); }}>
        <div className="flex items-start gap-3 rounded-16 bg-background-secondary p-4">
          <MessageSquareText className="mt-0.5 shrink-0 text-icon-brand" size={20} aria-hidden />
          <p className="min-w-0 text-body-2 text-text-secondary">
            {t("We texted a code to", "কোড পাঠানো হয়েছে")} <span className="font-medium text-text-primary">{phoneText(phone)}</span>{t(". It can take a minute.", " নম্বরে। এক মিনিট লাগতে পারে।")}
          </p>
        </div>
        {error && <Alert status="error" title={error} live="assertive" />}
        <OTPInput key={tries} value={code} onChange={setCode} autoFocus label={t("6-digit code", "৬ সংখ্যার কোড")} />
        <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={code.length !== 6}>{button}</Button>
        <div className="flex flex-wrap items-center justify-between gap-3 text-label-3">
          <button type="button" className="min-h-11 rounded-4 font-medium text-text-brand hover:underline disabled:text-text-disabled disabled:no-underline" disabled={wait > 0 || busy}
            onClick={async () => { if (await onAgain()) { clear(); setWait(AGAIN_AFTER); } }}>
            {wait > 0 ? t(`Send a new code in ${wait}s`, `${digits(lang, wait)} সেকেন্ড পরে নতুন কোড`) : t("Send a new code", "নতুন কোড পাঠান")}
          </button>
          <button type="button" className="min-h-11 rounded-4 font-medium text-text-secondary hover:text-text-primary" disabled={busy} onClick={onChange}>{changeLabel ?? t("Change number", "নম্বর বদলান")}</button>
        </div>
      </form>
    </>
  );
}
