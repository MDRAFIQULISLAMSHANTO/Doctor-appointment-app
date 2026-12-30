"use client";
// Plan: this month's use against the plan's limit, the three plans, paying
// BookMyDoc by bKash or Nagad (Send Money, then the transaction ID), and the
// doctor's payments with their status.
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Phone } from "lucide-react";
import { Alert, Badge, Banner, Button, Card, Modal, SegmentedControl, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { dateText } from "@/lib/doctor/format";
import { digits, monthName, pick, taka, type Lang } from "@/lib/i18n";

type PlanKey = "free" | "starter" | "pro";
type Period = "month" | "year";
type Prices = { free: { limit: number | null }; starter: { limit: number | null; month: number; year: number }; pro: { limit: number | null; month: number; year: number } };
type Payment = { id: string; plan: Exclude<PlanKey, "free">; period: Period; amount: number; method: "bkash" | "nagad"; trx_id: string; status: "pending" | "confirmed" | "rejected"; note: string | null; starts_at: string | null; ends_at: string | null; created_at: string };
type Data = {
  full: boolean; plan: PlanKey; until: string | null; ended: string | null; month: string; used: number; limit: number | null;
  prices: Prices; numbers: { bkash: string; nagad: string }; support: { phone: string; email: string }; payments: Payment[];
};

const NAMES: Record<PlanKey, string> = { free: "Free", starter: "Starter", pro: "Pro" };
const METHOD: Record<string, string> = { bkash: "bKash", nagad: "Nagad" };
const NAMES_BN: Record<PlanKey, string> = { free: "ফ্রি", starter: "স্টার্টার", pro: "প্রো" };
const planName = (lang: Lang, k: PlanKey) => (lang === "bn" ? NAMES_BN : NAMES)[k];
const limitText = (lang: Lang, l: number | null) => (l === null ? pick(lang, "No limit on appointments", "যত খুশি অ্যাপয়েন্টমেন্ট") : pick(lang, `${l} appointments a month`, `মাসে ${digits(lang, l)}টি অ্যাপয়েন্টমেন্ট`));

export function Plan() {
  const { t, lang } = useLang();
  const tk = (n: number) => taka(lang, n);
  const { show } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<Period>("month");
  const [paying, setPaying] = useState<Exclude<PlanKey, "free"> | null>(null);

  const load = useCallback(() => {
    fetch("/api/doctor/plan")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: Data) => setData(j))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <Shell><Alert status="error" title={t("Couldn't load your plan", "আপনার প্ল্যান আনা যায়নি")} description={t("Check your connection and refresh the page.", "ইন্টারনেট দেখে পেজটি আবার খুলুন।")} /></Shell>;
  if (!data) return <Shell><div className="h-40 animate-pulse rounded-16 bg-background-tertiary" /></Shell>;

  const share = data.limit ? Math.min(1, data.used / data.limit) : 0;
  const yearSaves = (k: "starter" | "pro") => data.prices[k].month * 12 - data.prices[k].year;

  return (
    <Shell>
      {!data.full && (
        <Banner status="information" title={t("Paid plans open after the database update", "ডাটাবেস আপডেটের পর পেইড প্ল্যান চালু হবে")} description={t("You can keep using BookMyDoc on Free. Paying for a plan becomes available as soon as the update is done.", "ততদিন ফ্রি প্ল্যানে BookMyDoc চালাতে পারবেন। আপডেট হলেই প্ল্যান কেনা যাবে।")} />
      )}

      {data.ended && (
        <Alert status="information" title={t(`Your plan ended on ${dateText(lang, data.ended)}`, `আপনার প্ল্যান ${dateText(lang, data.ended)} তারিখে শেষ হয়েছে`)} description={t("You're on Free now. Nothing is locked or deleted; only the monthly limit changed.", "এখন আপনি ফ্রি প্ল্যানে। কিছুই বন্ধ বা মোছা হয়নি, শুধু মাসের সীমা বদলেছে।")} />
      )}

      <Card title={t(`${monthName(lang, `${data.month}-01`)} so far`, `${monthName(lang, `${data.month}-01`)} মাসে এ পর্যন্ত`)} description={data.plan === "free" ? t("You're on Free.", "আপনি ফ্রি প্ল্যানে আছেন।") : t(`You're on ${NAMES[data.plan]}${data.until ? ` until ${dateText(lang, data.until)}` : ""}.`, `আপনি ${planName(lang, data.plan)} প্ল্যানে আছেন${data.until ? `, ${dateText(lang, data.until)} পর্যন্ত` : ""}।`)}>
        <div className="mt-4">
          <p className="text-h4 font-semibold text-text-primary">
            {digits(lang, data.used)}
            <span className="text-body-1 font-normal text-text-secondary">{data.limit === null ? t(" appointments", "টি অ্যাপয়েন্টমেন্ট") : t(` of ${data.limit} appointments`, ` / ${digits(lang, data.limit)}টি অ্যাপয়েন্টমেন্ট`)}</span>
          </p>
          {data.limit !== null && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-background-tertiary" role="progressbar" aria-valuemin={0} aria-valuemax={data.limit} aria-valuenow={data.used} aria-label={t("Appointments used this month", "এ মাসে ব্যবহৃত অ্যাপয়েন্টমেন্ট")}>
              <div className={cx("h-full rounded-full transition-[width] duration-500", share >= 1 ? "bg-status-error-base" : share >= 0.8 ? "bg-status-warning-base" : "bg-brand-base")} style={{ width: `${share * 100}%` }} />
            </div>
          )}
          <p className="mt-3 text-body-2 text-text-secondary">
            {data.limit !== null && data.used >= data.limit
              ? t("Online booking is closed for the rest of this month. You can still add walk-in and phone patients.", "এ মাসের বাকি দিন অনলাইন বুকিং বন্ধ। সরাসরি আসা ও ফোনের রোগী এখনও যোগ করতে পারবেন।")
              : t("Online, phone and walk-in patients all count. At the limit only online booking stops, until the month ends.", "অনলাইন, ফোন ও সরাসরি আসা সব রোগী গোনা হয়। সীমায় পৌঁছালে মাস শেষ হওয়া পর্যন্ত শুধু অনলাইন বুকিং বন্ধ থাকে।")}
          </p>
        </div>
      </Card>

      <section aria-labelledby="plans-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="plans-title" className="text-h5 font-semibold text-text-primary">{t("Plans", "প্ল্যান")}</h2>
          <SegmentedControl label={t("Pay for", "কত দিনের জন্য")} value={period} onChange={(v) => setPeriod(v as Period)} segments={[{ value: "month", label: t("1 month", "১ মাস") }, { value: "year", label: t("1 year", "১ বছর") }]} />
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {(["free", "starter", "pro"] as PlanKey[]).map((k) => {
            const current = data.plan === k;
            const price = k === "free" ? 0 : data.prices[k][period];
            return (
              <li key={k} className={cx("flex flex-col rounded-20 border bg-background-primary p-5", current ? "border-border-brand shadow-layered-sm" : "border-border-tertiary")}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-h6 font-semibold text-text-primary">{planName(lang, k)}</h3>
                  {current && <Badge color="brand" size="sm">{t("Your plan", "আপনার প্ল্যান")}</Badge>}
                </div>
                <p className="mt-3 text-h3 font-semibold text-text-primary">
                  {tk(price)}
                  {k !== "free" && <span className="text-body-2 font-normal text-text-secondary">{period === "month" ? t(" a month", " / মাস") : t(" a year", " / বছর")}</span>}
                </p>
                <p className="mt-1 text-body-2 text-text-secondary">{limitText(lang, data.prices[k].limit)}</p>
                {k !== "free" && period === "year" && yearSaves(k) > 0 && (
                  <p className="mt-1 text-body-3 font-medium text-status-success-dark">{t(`${tk(yearSaves(k))} less than paying monthly`, `মাসে মাসে দেওয়ার চেয়ে ${tk(yearSaves(k))} কম`)}</p>
                )}
                <div className="mt-auto pt-5">
                  {k === "free" ? (
                    <p className="text-body-3 text-text-tertiary">{current ? t("Pay for a plan any time.", "যেকোনো সময় প্ল্যান নিতে পারেন।") : t("You return to Free when a paid plan ends.", "পেইড প্ল্যান শেষ হলে ফ্রিতে ফিরবেন।")}</p>
                  ) : (
                    <Button fullWidth variant={current ? "secondary" : "primary"} disabled={!data.full} onClick={() => setPaying(k)}>
                      {current ? (period === "month" ? t("Add a month", "আরও এক মাস") : t("Add a year", "আরও এক বছর")) : t(`Choose ${NAMES[k]}`, `${planName(lang, k)} নিন`)}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {data.payments.length > 0 && (
        <Card title={t("Your payments", "আপনার পেমেন্ট")} description={t("We check each payment by hand, usually within a few hours.", "আমরা প্রতিটি পেমেন্ট নিজে দেখি, সাধারণত কয়েক ঘণ্টার মধ্যে।")}>
          <ul className="mt-3 flex flex-col">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border-tertiary py-3 first:border-t-0">
                <div className="min-w-0">
                  <p className="text-label-2 font-medium text-text-primary">{planName(lang, p.plan)}, {p.period === "month" ? t("1 month", "১ মাস") : t("1 year", "১ বছর")} · {tk(p.amount)}</p>
                  <p className="text-body-3 text-text-secondary">
                    {dateText(lang, p.created_at)} · {METHOD[p.method]} {p.trx_id}
                    {p.status === "confirmed" && p.ends_at ? t(` · runs until ${dateText(lang, p.ends_at)}`, ` · ${dateText(lang, p.ends_at)} পর্যন্ত চলবে`) : ""}
                    {p.status === "rejected" && p.note ? ` · ${p.note}` : ""}
                  </p>
                </div>
                <Badge size="sm" color={p.status === "confirmed" ? "green" : p.status === "rejected" ? "red" : "yellow"}>
                  {p.status === "confirmed" ? t("Confirmed", "নিশ্চিত") : p.status === "rejected" ? t("Not found", "পাওয়া যায়নি") : t("Being checked", "দেখা হচ্ছে")}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="flex items-center gap-2 text-body-2 text-text-secondary">
        <Phone size={16} aria-hidden /> {t("Questions about paying? Call", "টাকা দেওয়া নিয়ে প্রশ্ন? কল করুন")} <a href={`tel:${data.support.phone}`} className="font-medium text-text-brand hover:underline">{data.support.phone}</a>
      </p>

      {paying && (
        <PayModal
          plan={paying}
          period={period}
          amount={data.prices[paying][period]}
          numbers={data.numbers}
          onClose={() => setPaying(null)}
          onSent={() => {
            setPaying(null);
            show({ status: "success", title: t("Payment sent for checking", "পেমেন্ট যাচাইয়ের জন্য পাঠানো হয়েছে"), description: t("Your plan starts as soon as we confirm it.", "আমরা নিশ্চিত করলেই প্ল্যান শুরু হবে।") });
            load();
          }}
        />
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useLang();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">{t("Plan", "প্ল্যান")}</h1>
        <p className="mt-1 text-body-2 text-text-secondary">{t("What you pay BookMyDoc, and how much of this month you've used.", "BookMyDoc-কে কত দেন, আর এ মাসে কতটা ব্যবহার হয়েছে।")}</p>
      </div>
      {children}
    </div>
  );
}

function PayModal({ plan, period, amount, numbers, onClose, onSent }: {
  plan: Exclude<PlanKey, "free">; period: Period; amount: number; numbers: { bkash: string; nagad: string }; onClose: () => void; onSent: () => void;
}) {
  const { t, lang } = useLang();
  const [method, setMethod] = useState<"bkash" | "nagad">("bkash");
  const [trx, setTrx] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const number = numbers[method];
  const app = METHOD[method];

  async function send() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/doctor/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, period, method, trx_id: trx }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(j.error || t("Couldn't send it. Try again.", "পাঠানো যায়নি। আবার চেষ্টা করুন।"));
    onSent();
  }

  async function copy() {
    await navigator.clipboard?.writeText(number).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={t(`Pay for ${NAMES[plan]}, ${period === "month" ? t("1 month", "১ মাস") : t("1 year", "১ বছর")}`, `${planName(lang, plan)} প্ল্যানের টাকা দিন, ${period === "month" ? "১ মাস" : "১ বছর"}`)}
      description={t("Send the money from your phone, then tell us the transaction ID.", "ফোন থেকে টাকা পাঠান, তারপর Transaction ID লিখুন।")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("Cancel", "বাতিল")}</Button>
          <Button onClick={send} loading={busy} disabled={trx.replace(/\s/g, "").length < 6}>{t("Send for checking", "যাচাইয়ের জন্য পাঠান")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl label={t("Pay with", "যেভাবে দেবেন")} fullWidth value={method} onChange={(v) => setMethod(v as "bkash" | "nagad")} segments={[{ value: "bkash", label: "bKash" }, { value: "nagad", label: "Nagad" }]} />
        <ol className="flex flex-col gap-3">
          <li className="flex gap-3">
            <Step n={1} />
            <p className="text-body-2 text-text-primary">{lang === "bn" ? <>{app} অ্যাপ খুলে <b className="font-semibold">Send Money</b> বেছে নিন।</> : <>Open your {app} app and choose <b className="font-semibold">Send Money</b>.</>}</p>
          </li>
          <li className="flex gap-3">
            <Step n={2} />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-body-2 text-text-primary">{lang === "bn" ? <>এই নম্বরে <b className="font-semibold">{taka(lang, amount)}</b> পাঠান:</> : <>Send <b className="font-semibold">{taka(lang, amount)}</b> to this number:</>}</p>
              <div className="flex items-center justify-between gap-2 rounded-12 bg-background-secondary px-4 py-3">
                <span className="text-h5 font-semibold tracking-wide text-text-primary">{number}</span>
                <Button size="sm" variant="secondary" leftIcon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} onClick={copy}>{copied ? t("Copied", "কপি হয়েছে") : t("Copy", "কপি")}</Button>
              </div>
            </div>
          </li>
          <li className="flex gap-3">
            <Step n={3} />
            <div className="min-w-0 flex-1">
              <TextInput
                label={t(`Transaction ID from ${app}'s message`, `${app}-এর মেসেজের Transaction ID`)}
                value={trx}
                onChange={(e) => setTrx(e.target.value.toUpperCase())}
                placeholder="9BG4RT2XLM"
                autoComplete="off"
                maxLength={24}
                error={error || undefined}
              />
            </div>
          </li>
        </ol>
        <p className="text-body-3 text-text-secondary">{t("We check payments by hand, usually within a few hours. Your plan starts when we confirm it, and the days you paid for are never cut short.", "আমরা পেমেন্ট নিজে দেখি, সাধারণত কয়েক ঘণ্টার মধ্যে। নিশ্চিত হলে প্ল্যান শুরু হয়, আর কেনা দিন কখনও কমে না।")}</p>
      </div>
    </Modal>
  );
}

function Step({ n }: { n: number }) {
  return <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-subtle text-label-3 font-semibold text-text-brand" aria-hidden>{n}</span>;
}
