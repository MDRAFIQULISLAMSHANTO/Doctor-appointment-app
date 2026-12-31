"use client";
// "Get ready for patients": the few things that make a doctor's page worth
// booking from. Shown on Today until done or hidden.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { digits } from "@/lib/i18n";

type Steps = { photo: boolean; hours: boolean; fees: boolean; chamber: boolean; published: boolean; shared: boolean };

const STEPS: { key: keyof Steps; label: string; hint: string; bn: [string, string]; href: string }[] = [
  { key: "hours", label: "Set your chamber hours", hint: "Patients can only book the times you sit.", bn: ["চেম্বারের সময় দিন", "আপনি বসার সময়েই শুধু রোগীরা বুক করতে পারবেন।"], href: "/doctor/settings" },
  { key: "fees", label: "Add your fees", hint: "New patient, follow-up, showing reports.", bn: ["ফি যোগ করুন", "নতুন রোগী, ফলো-আপ, রিপোর্ট দেখানো।"], href: "/doctor/page" },
  { key: "chamber", label: "Add your chamber address", hint: "So patients find you on the day.", bn: ["চেম্বারের ঠিকানা দিন", "যাতে রোগীরা সেদিন খুঁজে পান।"], href: "/doctor/page" },
  { key: "photo", label: "Add your photo", hint: "Patients trust a face they can see.", bn: ["আপনার ছবি দিন", "মুখ দেখলে রোগীরা ভরসা পান।"], href: "/doctor/page" },
  { key: "published", label: "Publish your page", hint: "Until then only you can see it and nobody can book.", bn: ["পেজ প্রকাশ করুন", "তার আগে শুধু আপনি দেখতে পাবেন, কেউ বুক করতে পারবেন না।"], href: "/doctor/page#status" },
  { key: "shared", label: "Share your page", hint: "Print the QR poster for your chamber, or send the link.", bn: ["পেজ শেয়ার করুন", "চেম্বারের জন্য QR পোস্টার প্রিন্ট করুন, বা লিংক পাঠান।"], href: "/doctor/poster" },
];

export function SetupChecklist() {
  const { t, lang } = useLang();
  const [steps, setSteps] = useState<Steps | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let live = true;
    fetch("/api/doctor/setup").then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!live || !j) return;
      setSteps(j.steps);
      setHidden(j.hidden);
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  if (!steps || hidden) return null;
  const done = STEPS.filter((s) => steps[s.key]).length;
  if (done === STEPS.length) return null;

  function hide() {
    setHidden(true);
    void fetch("/api/doctor/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden: true }) });
  }

  return (
    <section aria-labelledby="setup-title" className="w-full max-w-md rounded-16 border border-border-tertiary bg-background-primary p-4 text-left">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="setup-title" className="text-label-2 font-semibold text-text-primary">{t("Get ready for patients", "রোগীর জন্য তৈরি হোন")}</h2>
          <p className="text-body-3 text-text-secondary">{t(`${done} of ${STEPS.length} done`, `${digits(lang, STEPS.length)}টির মধ্যে ${digits(lang, done)}টি হয়েছে`)}</p>
        </div>
        <button type="button" onClick={hide} aria-label={t("Hide this list", "তালিকা লুকান")} className="rounded-8 p-1 text-text-tertiary hover:bg-background-hover hover:text-text-primary">
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="mt-3 h-1 rounded-4 bg-background-tertiary" aria-hidden>
        <div className="h-full rounded-4 bg-brand-base transition-[width] duration-500" style={{ width: `${(done / STEPS.length) * 100}%` }} />
      </div>
      <ol className="mt-3 flex flex-col">
        {STEPS.map((s) => {
          const ok = steps[s.key];
          return (
            <li key={s.key}>
              <Link href={s.href} className="group flex items-center gap-3 rounded-10 px-2 py-2 hover:bg-background-hover">
                <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full border", ok ? "border-transparent bg-brand-base text-text-inverted" : "border-border-secondary text-transparent")}>
                  <Check size={14} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block text-label-3 font-medium", ok ? "text-text-tertiary line-through" : "text-text-primary")}>{lang === "bn" ? s.bn[0] : s.label}</span>
                  {!ok && <span className="block text-body-3 text-text-secondary">{lang === "bn" ? s.bn[1] : s.hint}</span>}
                </span>
                {!ok && <ChevronRight size={16} aria-hidden className="text-text-tertiary group-hover:text-text-primary" />}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
