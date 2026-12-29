"use client";
// BookMyDoc staff: check doctors' plan payments against the bKash / Nagad
// statement, and set prices, limits, the numbers doctors pay to and the
// support contact.
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Banner, Button, Card, Modal, TextArea, TextInput, useToast } from "@/components/ds";
import { fullDate } from "@/lib/doctor/format";

type Pay = {
  id: string; doctor_id: string; plan: "starter" | "pro"; period: "month" | "year"; amount: number; method: "bkash" | "nagad";
  trx_id: string; status: "pending" | "confirmed" | "rejected"; note: string | null; ends_at: string | null; decided_at: string | null;
  decided_by: string | null; created_at: string;
  doctors: { name: string; slug: string; phone: string | null; plan: string | null; plan_until: string | null } | null;
};
type Prices = { free: { limit: number | null }; starter: { limit: number | null; month: number; year: number }; pro: { limit: number | null; month: number; year: number } };
type Settings = { full: boolean; plans: Prices; payment_numbers: { bkash: string; nagad: string }; support: { phone: string; email: string } };

const METHOD = { bkash: "bKash", nagad: "Nagad" } as const;
const PLAN = { starter: "Starter", pro: "Pro" } as const;
const tk = (n: number) => `৳${new Intl.NumberFormat("en-IN").format(n)}`;
const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function PaymentsDesk() {
  const { show } = useToast();
  const [pending, setPending] = useState<Pay[] | null>(null);
  const [decided, setDecided] = useState<Pay[]>([]);
  const [full, setFull] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Pay | null>(null);
  const [confirming, setConfirming] = useState<Pay | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    fetch("/api/super-admin/payments")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { full: boolean; pending: Pay[]; decided: Pay[] }) => { setFull(j.full); setPending(j.pending); setDecided(j.decided); })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  async function decide(p: Pay, action: "confirm" | "reject", why = "") {
    setBusy(p.id);
    const r = await fetch("/api/super-admin/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, action, note: why }) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't save. Try again." }); load(); return; }
    show({ status: "success", title: action === "confirm" ? `${p.doctors?.name ?? "Doctor"} is on ${PLAN[p.plan]} until ${fullDate(j.ends_at)}` : "Payment marked as not found" });
    setRejecting(null); setConfirming(null); setNote("");
    load();
  }

  return (
    <div className="space-y-6">
      {failed && <Alert status="error" title="Couldn't load payments" description="Check your connection and refresh the page." />}
      {!full && <Banner status="warning" title="Run the database update first" description="Paste supabase/RUN_THIS_ONCE.sql into the Supabase SQL editor. Payments and settings start working after that." />}

      <Card title="Payments to check" description="Find each transaction ID in the bKash or Nagad statement before confirming. Confirming starts the plan straight away.">
        <div className="mt-4">
          {pending === null ? (
            <div className="h-24 animate-pulse rounded-12 bg-background-tertiary" />
          ) : pending.length === 0 ? (
            <p className="text-body-2 text-text-secondary">Nothing waiting. New payments show here as doctors send them.</p>
          ) : (
            <ul className="divide-y divide-border-tertiary">
              {pending.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-label-2 font-semibold text-text-primary">{p.doctors?.name ?? "Unknown doctor"} <span className="font-normal text-text-tertiary">/{p.doctors?.slug}</span></p>
                    <p className="text-body-3 text-text-secondary">
                      {PLAN[p.plan]}, a {p.period} · {tk(p.amount)} by {METHOD[p.method]} · sent {when(p.created_at)}
                    </p>
                    <p className="mt-1 font-mono text-label-2 tracking-wide text-text-primary">{p.trx_id}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={busy === p.id} onClick={() => { setRejecting(p); setNote(""); }}>Not found</Button>
                    <Button size="sm" loading={busy === p.id} onClick={() => setConfirming(p)}>Confirm</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card title="Recently decided">
        <div className="mt-4">
          {decided.length === 0 ? (
            <p className="text-body-2 text-text-secondary">No decisions yet.</p>
          ) : (
            <ul className="divide-y divide-border-tertiary">
              {decided.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-label-2 font-medium text-text-primary">{p.doctors?.name ?? "Unknown doctor"} · {PLAN[p.plan]}, a {p.period} · {tk(p.amount)}</p>
                    <p className="text-body-3 text-text-secondary">
                      {METHOD[p.method]} {p.trx_id}{p.decided_at ? ` · ${when(p.decided_at)}` : ""}{p.status === "confirmed" && p.ends_at ? ` · until ${fullDate(p.ends_at)}` : ""}{p.note ? ` · ${p.note}` : ""}
                    </p>
                  </div>
                  {p.status === "confirmed" ? <Badge color="green" size="sm">Confirmed</Badge> : <Badge color="red" size="sm">Not found</Badge>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <SettingsForm />

      <Modal
        open={!!confirming}
        onClose={() => setConfirming(null)}
        title="Confirm this payment?"
        description={confirming ? `${confirming.doctors?.name ?? "The doctor"} moves to ${PLAN[confirming.plan]} for a ${confirming.period}. Only confirm if ${confirming.trx_id} is in the ${METHOD[confirming.method]} statement for ${tk(confirming.amount)}.` : ""}
        size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => setConfirming(null)}>Back</Button>
          <Button loading={busy === confirming?.id} onClick={() => confirming && decide(confirming, "confirm")}>Confirm payment</Button>
        </>}
      />

      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title="Mark as not found"
        description="The doctor sees this note on their Plan page."
        type="destructive"
        size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => setRejecting(null)}>Back</Button>
          <Button variant="destructive" disabled={!note.trim()} loading={busy === rejecting?.id} onClick={() => rejecting && decide(rejecting, "reject", note)}>Mark as not found</Button>
        </>}
      >
        <TextArea label="Why" value={note} onChange={(e) => setNote(e.target.value)} placeholder="No payment with this transaction ID. Please check and send it again." maxLength={200} rows={3} />
      </Modal>
    </div>
  );
}

function SettingsForm() {
  const { show } = useToast();
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/super-admin/settings").then((r) => (r.ok ? r.json() : null)).then((j) => j && setS(j)).catch(() => {});
  }, []);
  if (!s) return <div className="h-40 animate-pulse rounded-16 bg-background-tertiary" />;

  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const setPlan = (k: "free" | "starter" | "pro", f: "limit" | "month" | "year", v: string) =>
    setS({ ...s, plans: { ...s.plans, [k]: { ...s.plans[k], [f]: f === "limit" ? num(v) : Number(v || 0) } } });

  async function save() {
    if (!s) return;
    setSaving(true);
    const r = await fetch("/api/super-admin/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plans: s.plans, payment_numbers: s.payment_numbers, support: s.support }) });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    show(r.ok ? { status: "success", title: "Settings saved" } : { status: "error", title: j.error || "Couldn't save. Try again." });
  }

  return (
    <Card title="Prices, numbers and support" description="Doctors see these on their Plan and Help pages." footer={<Button loading={saving} disabled={!s.full} onClick={save}>Save settings</Button>}>
      <div className="mt-4 grid gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput label="Free: appointments a month" inputMode="numeric" value={s.plans.free.limit ?? ""} onChange={(e) => setPlan("free", "limit", e.target.value)} />
          <TextInput label="Starter: appointments a month" inputMode="numeric" value={s.plans.starter.limit ?? ""} onChange={(e) => setPlan("starter", "limit", e.target.value)} />
          <TextInput label="Pro: appointments a month" hint="Leave empty for no limit" optional inputMode="numeric" value={s.plans.pro.limit ?? ""} onChange={(e) => setPlan("pro", "limit", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <TextInput label="Starter, a month (৳)" inputMode="numeric" value={s.plans.starter.month} onChange={(e) => setPlan("starter", "month", e.target.value)} />
          <TextInput label="Starter, a year (৳)" inputMode="numeric" value={s.plans.starter.year} onChange={(e) => setPlan("starter", "year", e.target.value)} />
          <TextInput label="Pro, a month (৳)" inputMode="numeric" value={s.plans.pro.month} onChange={(e) => setPlan("pro", "month", e.target.value)} />
          <TextInput label="Pro, a year (৳)" inputMode="numeric" value={s.plans.pro.year} onChange={(e) => setPlan("pro", "year", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="bKash number doctors pay to" inputMode="tel" value={s.payment_numbers.bkash} onChange={(e) => setS({ ...s, payment_numbers: { ...s.payment_numbers, bkash: e.target.value } })} />
          <TextInput label="Nagad number doctors pay to" inputMode="tel" value={s.payment_numbers.nagad} onChange={(e) => setS({ ...s, payment_numbers: { ...s.payment_numbers, nagad: e.target.value } })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Support phone" inputMode="tel" value={s.support.phone} onChange={(e) => setS({ ...s, support: { ...s.support, phone: e.target.value } })} />
          <TextInput label="Support email" optional type="email" value={s.support.email} onChange={(e) => setS({ ...s, support: { ...s.support, email: e.target.value } })} />
        </div>
      </div>
    </Card>
  );
}
