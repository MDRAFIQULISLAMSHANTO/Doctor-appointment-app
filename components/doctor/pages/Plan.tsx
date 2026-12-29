"use client";
// Plan: this month's use against the plan's limit, the three plans, paying
// BookMyDoc by bKash or Nagad (Send Money, then the transaction ID), and the
// doctor's payments with their status.
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Phone } from "lucide-react";
import { Alert, Badge, Banner, Button, Card, Modal, SegmentedControl, TextInput, useToast } from "@/components/ds";
import { cx } from "@/lib/cx";
import { fullDate } from "@/lib/doctor/format";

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
const tk = (n: number) => `৳${new Intl.NumberFormat("en-IN").format(n)}`;
const limitText = (l: number | null) => (l === null ? "No limit on appointments" : `${l} appointments a month`);
const monthName = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "long" }).format(new Date(`${m}-01T00:00:00`));

export function Plan() {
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

  if (failed) return <Shell><Alert status="error" title="Couldn't load your plan" description="Check your connection and refresh the page." /></Shell>;
  if (!data) return <Shell><div className="h-40 animate-pulse rounded-16 bg-background-tertiary" /></Shell>;

  const share = data.limit ? Math.min(1, data.used / data.limit) : 0;
  const yearSaves = (k: "starter" | "pro") => data.prices[k].month * 12 - data.prices[k].year;

  return (
    <Shell>
      {!data.full && (
        <Banner status="information" title="Paid plans open after the database update" description="You can keep using BookMyDoc on Free. Paying for a plan becomes available as soon as the update is done." />
      )}

      {data.ended && (
        <Alert status="information" title={`Your plan ended on ${fullDate(data.ended)}`} description="You're on Free now. Nothing is locked or deleted; only the monthly limit changed." />
      )}

      <Card title={`${monthName(data.month)} so far`} description={data.plan === "free" ? "You're on Free." : `You're on ${NAMES[data.plan]}${data.until ? ` until ${fullDate(data.until)}` : ""}.`}>
        <div className="mt-4">
          <p className="text-h4 font-semibold text-text-primary">
            {data.used}
            <span className="text-body-1 font-normal text-text-secondary">{data.limit === null ? " appointments" : ` of ${data.limit} appointments`}</span>
          </p>
          {data.limit !== null && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-background-tertiary" role="progressbar" aria-valuemin={0} aria-valuemax={data.limit} aria-valuenow={data.used} aria-label="Appointments used this month">
              <div className={cx("h-full rounded-full transition-[width] duration-500", share >= 1 ? "bg-status-error-base" : share >= 0.8 ? "bg-status-warning-base" : "bg-brand-base")} style={{ width: `${share * 100}%` }} />
            </div>
          )}
          <p className="mt-3 text-body-2 text-text-secondary">
            {data.limit !== null && data.used >= data.limit
              ? "Online booking is closed for the rest of this month. You can still add walk-in and phone patients."
              : "Online, phone and walk-in patients all count. At the limit only online booking stops, until the month ends."}
          </p>
        </div>
      </Card>

      <section aria-labelledby="plans-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="plans-title" className="text-h5 font-semibold text-text-primary">Plans</h2>
          <SegmentedControl label="Pay for" value={period} onChange={(v) => setPeriod(v as Period)} segments={[{ value: "month", label: "1 month" }, { value: "year", label: "1 year" }]} />
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {(["free", "starter", "pro"] as PlanKey[]).map((k) => {
            const current = data.plan === k;
            const price = k === "free" ? 0 : data.prices[k][period];
            return (
              <li key={k} className={cx("flex flex-col rounded-20 border bg-background-primary p-5", current ? "border-border-brand shadow-layered-sm" : "border-border-tertiary")}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-h6 font-semibold text-text-primary">{NAMES[k]}</h3>
                  {current && <Badge color="brand" size="sm">Your plan</Badge>}
                </div>
                <p className="mt-3 text-h3 font-semibold text-text-primary">
                  {tk(price)}
                  {k !== "free" && <span className="text-body-2 font-normal text-text-secondary">{period === "month" ? " a month" : " a year"}</span>}
                </p>
                <p className="mt-1 text-body-2 text-text-secondary">{limitText(data.prices[k].limit)}</p>
                {k !== "free" && period === "year" && yearSaves(k) > 0 && (
                  <p className="mt-1 text-body-3 font-medium text-status-success-dark">{tk(yearSaves(k))} less than paying monthly</p>
                )}
                <div className="mt-auto pt-5">
                  {k === "free" ? (
                    <p className="text-body-3 text-text-tertiary">{current ? "Pay for a plan any time." : "You return to Free when a paid plan ends."}</p>
                  ) : (
                    <Button fullWidth variant={current ? "secondary" : "primary"} disabled={!data.full} onClick={() => setPaying(k)}>
                      {current ? `Add ${period === "month" ? "a month" : "a year"}` : `Choose ${NAMES[k]}`}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {data.payments.length > 0 && (
        <Card title="Your payments" description="We check each payment by hand, usually within a few hours.">
          <ul className="mt-3 flex flex-col">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border-tertiary py-3 first:border-t-0">
                <div className="min-w-0">
                  <p className="text-label-2 font-medium text-text-primary">{NAMES[p.plan]}, {p.period === "month" ? "1 month" : "1 year"} · {tk(p.amount)}</p>
                  <p className="text-body-3 text-text-secondary">
                    {fullDate(p.created_at)} · {METHOD[p.method]} {p.trx_id}
                    {p.status === "confirmed" && p.ends_at ? ` · runs until ${fullDate(p.ends_at)}` : ""}
                    {p.status === "rejected" && p.note ? ` · ${p.note}` : ""}
                  </p>
                </div>
                <Badge size="sm" color={p.status === "confirmed" ? "green" : p.status === "rejected" ? "red" : "yellow"}>
                  {p.status === "confirmed" ? "Confirmed" : p.status === "rejected" ? "Not found" : "Being checked"}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="flex items-center gap-2 text-body-2 text-text-secondary">
        <Phone size={16} aria-hidden /> Questions about paying? Call <a href={`tel:${data.support.phone}`} className="font-medium text-text-brand hover:underline">{data.support.phone}</a>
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
            show({ status: "success", title: "Payment sent for checking", description: "Your plan starts as soon as we confirm it." });
            load();
          }}
        />
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">Plan</h1>
        <p className="mt-1 text-body-2 text-text-secondary">What you pay BookMyDoc, and how much of this month you&apos;ve used.</p>
      </div>
      {children}
    </div>
  );
}

function PayModal({ plan, period, amount, numbers, onClose, onSent }: {
  plan: Exclude<PlanKey, "free">; period: Period; amount: number; numbers: { bkash: string; nagad: string }; onClose: () => void; onSent: () => void;
}) {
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
    if (!res.ok) return setError(j.error || "Couldn't send it. Try again.");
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
      title={`Pay for ${NAMES[plan]}, ${period === "month" ? "1 month" : "1 year"}`}
      description="Send the money from your phone, then tell us the transaction ID."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={send} loading={busy} disabled={trx.replace(/\s/g, "").length < 6}>Send for checking</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl label="Pay with" fullWidth value={method} onChange={(v) => setMethod(v as "bkash" | "nagad")} segments={[{ value: "bkash", label: "bKash" }, { value: "nagad", label: "Nagad" }]} />
        <ol className="flex flex-col gap-3">
          <li className="flex gap-3">
            <Step n={1} />
            <p className="text-body-2 text-text-primary">Open your {app} app and choose <b className="font-semibold">Send Money</b>.</p>
          </li>
          <li className="flex gap-3">
            <Step n={2} />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-body-2 text-text-primary">Send <b className="font-semibold">{tk(amount)}</b> to this number:</p>
              <div className="flex items-center justify-between gap-2 rounded-12 bg-background-secondary px-4 py-3">
                <span className="text-h5 font-semibold tracking-wide text-text-primary">{number}</span>
                <Button size="sm" variant="secondary" leftIcon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} onClick={copy}>{copied ? "Copied" : "Copy"}</Button>
              </div>
            </div>
          </li>
          <li className="flex gap-3">
            <Step n={3} />
            <div className="min-w-0 flex-1">
              <TextInput
                label={`Transaction ID from ${app}'s message`}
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
        <p className="text-body-3 text-text-secondary">We check payments by hand, usually within a few hours. Your plan starts when we confirm it, and the days you paid for are never cut short.</p>
      </div>
    </Modal>
  );
}

function Step({ n }: { n: number }) {
  return <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-subtle text-label-3 font-semibold text-text-brand" aria-hidden>{n}</span>;
}
