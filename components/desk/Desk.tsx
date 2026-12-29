"use client";
// The front desk: today's list for the doctor's assistant. Mark arrivals,
// call the next patient, take fees and add walk-ins. Refreshes on its own
// so the desk and the doctor see the same list.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Megaphone, Phone, Plus, RefreshCw } from "lucide-react";
import { Alert, Badge, Banner, Button, Modal, SegmentedControl, TextInput, useToast, type BadgeColor } from "@/components/ds";
import { Logo } from "@/components/Logo";
import { SignOut } from "./SignOut";

type Visit = {
  id: string; serial: number | null; time: string; status: string; session: number; emergency: boolean; called_at: string | null;
  paid_amount: number | null; paid_method: string | null; fee: number | null; visit_type: string; service: string | null;
  walk_in: boolean; name: string; phone: string | null; code: string | null;
};
type Fee = { id: string; name: string; fee: number | null };
type Data = { full: boolean; date: string; me: { name: string }; doctor: { name: string; slug: string; currency: string }; fees: Fee[]; visits: Visit[] };

const STATUS: Record<string, { label: string; color: BadgeColor }> = {
  scheduled: { label: "Booked", color: "gray" },
  "checked-in": { label: "Waiting", color: "orange" },
  "in-consultation": { label: "With doctor", color: "blue" },
  "checked-out": { label: "Done", color: "green" },
  "no-show": { label: "Didn't come", color: "red" },
  cancelled: { label: "Cancelled", color: "red" },
  "left-early": { label: "Left", color: "red" },
};
const METHOD: Record<string, string> = { cash: "cash", bkash: "bKash", nagad: "Nagad", free: "free" };
type Filter = "all" | "waiting" | "booked" | "done";

export function Desk() {
  const { show } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [paying, setPaying] = useState<Visit | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/desk", { cache: "no-store" });
      if (r.status === 401) { window.location.replace("/desk"); return; }
      if (!r.ok) throw new Error();
      setData(await r.json());
      setFailed(false);
    } catch { setFailed(true); }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 20_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { clearTimeout(first); clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [load]);

  async function act(body: Record<string, unknown>, done?: string) {
    setBusy(typeof body.id === "string" ? body.id : String(body.action));
    const r = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't save. Try again." }); load(); return false; }
    if (done) show({ status: "success", title: done });
    await load();
    return true;
  }

  const live = useMemo(() => (data?.visits ?? []).filter((v) => v.status !== "cancelled"), [data]);
  const waiting = live.filter((v) => v.status === "checked-in");
  const booked = live.filter((v) => v.status === "scheduled");
  const done = live.filter((v) => v.status === "checked-out" || v.status === "in-consultation");
  const taken = live.reduce((n, v) => n + (v.paid_amount ?? 0), 0);
  const calling = [...live].filter((v) => v.called_at && (v.status === "checked-in" || v.status === "in-consultation"))
    .sort((a, b) => (b.called_at ?? "").localeCompare(a.called_at ?? ""))[0];
  const next = waiting.filter((v) => !v.called_at).sort((a, b) => Number(b.emergency) - Number(a.emergency) || (a.serial ?? 999) - (b.serial ?? 999))[0];
  const shown = filter === "waiting" ? waiting : filter === "booked" ? booked : filter === "done" ? done : live;
  const cur = data?.doctor.currency || "৳";
  const today = data ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${data.date}T00:00:00`)) : "";

  return (
    <div className="min-h-dvh bg-background-secondary">
      <header className="sticky top-0 z-10 border-b border-border-tertiary bg-background-primary/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Logo size={22} />
            <div className="min-w-0">
              <p className="truncate text-label-2 font-semibold text-text-primary">{data ? `${data.doctor.name}'s desk` : "Front desk"}</p>
              <p className="truncate text-body-3 text-text-tertiary">{today}{data ? ` · ${data.me.name}` : ""}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-label-3">
            <Button size="xs" variant="ghost" iconOnly label="Refresh" leftIcon={<RefreshCw size={16} />} onClick={load} />
            <SignOut className="whitespace-nowrap text-text-secondary hover:text-text-primary" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-4 pb-24">
        {failed && <Alert status="error" title="Couldn't refresh the list" description="Check the internet. The list tries again on its own." />}
        {data && !data.full && <Banner status="information" title="Some buttons open after the database update" description="Calling patients in and taking fees need it. Arrivals and walk-ins work now." />}

        {!data ? (
          <div className="h-40 animate-pulse rounded-16 bg-background-tertiary" />
        ) : (
          <>
            <section className="grid grid-cols-4 gap-2" aria-label="Today so far">
              <Count label="Waiting" value={waiting.length} />
              <Count label="To come" value={booked.length} />
              <Count label="Seen" value={done.length} />
              <Count label="Taken" value={`${cur}${new Intl.NumberFormat("en-IN").format(taken)}`} />
            </section>

            <section className="rounded-16 border border-border-tertiary bg-background-primary p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-label-3 text-text-tertiary">Now calling</p>
                  <p className="truncate text-h5 font-semibold text-text-primary">
                    {calling ? `${calling.serial ? `#${calling.serial} ` : ""}${calling.name}` : "No one yet"}
                  </p>
                  {next && <p className="text-body-3 text-text-secondary">Next: {next.serial ? `#${next.serial} ` : ""}{next.name}{next.emergency ? " (urgent)" : ""}</p>}
                </div>
                <Button
                  leftIcon={<Megaphone size={18} aria-hidden />}
                  disabled={!next || !data.full}
                  loading={!!next && busy === next.id}
                  onClick={() => next && act({ action: "call", id: next.id }, `Calling ${next.name}`)}
                >
                  Call next
                </Button>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <SegmentedControl
                label="Show"
                size="sm"
                value={filter}
                onChange={(v) => setFilter(v as Filter)}
                segments={[
                  { value: "all", label: "All", count: live.length },
                  { value: "waiting", label: "Waiting", count: waiting.length },
                  { value: "booked", label: "Booked", count: booked.length },
                  { value: "done", label: "Seen", count: done.length },
                ]}
              />
              <Button size="sm" variant="secondary" leftIcon={<Plus size={16} aria-hidden />} onClick={() => setAdding(true)}>Walk-in</Button>
            </div>

            {shown.length === 0 ? (
              <p className="rounded-16 border border-dashed border-border-secondary px-4 py-10 text-center text-body-2 text-text-secondary">
                {live.length === 0 ? "No one booked for today yet. Add walk-ins as they arrive." : "No one here."}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {shown.map((v) => (
                  <li key={v.id} className="rounded-16 border border-border-tertiary bg-background-primary px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-10 bg-background-secondary text-label-2 font-semibold text-text-primary">
                          {v.serial ?? "–"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-label-1 font-semibold text-text-primary">
                            {v.name}
                            {v.emergency && <span className="ml-2 align-middle"><Badge color="red" size="sm">Urgent</Badge></span>}
                          </p>
                          <p className="text-body-3 text-text-secondary">
                            {v.time}
                            {v.walk_in ? " · walk-in" : ""}
                            {v.visit_type === "video" ? " · video" : ""}
                            {v.phone && <> · <a className="inline-flex items-center gap-1 text-text-brand" href={`tel:${v.phone}`}><Phone size={12} aria-hidden />{v.phone}</a></>}
                          </p>
                        </div>
                      </div>
                      <Badge color={STATUS[v.status]?.color ?? "gray"} size="sm">{STATUS[v.status]?.label ?? v.status}</Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {(v.status === "scheduled" || v.status === "no-show") && (
                        <Button size="xs" loading={busy === v.id} onClick={() => act({ action: "check-in", id: v.id }, `${v.name} is waiting`)}>Arrived</Button>
                      )}
                      {v.status === "scheduled" && (
                        <Button size="xs" variant="ghost" disabled={busy === v.id} onClick={() => act({ action: "no-show", id: v.id })}>Didn&apos;t come</Button>
                      )}
                      {v.paid_method ? (
                        <span className="text-label-3 text-text-secondary">Paid {v.paid_method === "free" ? "nothing (free)" : `${cur}${v.paid_amount ?? 0} ${METHOD[v.paid_method] ?? ""}`}</span>
                      ) : v.status !== "no-show" && (
                        <Button size="xs" variant="secondary" disabled={!data.full} onClick={() => setPaying(v)}>Take fee</Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>

      {paying && data && <FeeModal visit={paying} fees={data.fees} currency={cur} onClose={() => setPaying(null)} onSave={async (amount, method) => {
        if (await act({ action: "paid", id: paying.id, amount, method }, `Fee saved for ${paying.name}`)) setPaying(null);
      }} />}
      {adding && <WalkInModal onClose={() => setAdding(false)} onSave={async (b) => {
        if (await act({ action: "walk-in", ...b }, `${b.name} added`)) setAdding(false);
      }} />}
    </div>
  );
}

function Count({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-12 border border-border-tertiary bg-background-primary px-3 py-2.5">
      <p className="truncate text-h5 font-semibold text-text-primary">{value}</p>
      <p className="truncate text-body-3 text-text-tertiary">{label}</p>
    </div>
  );
}

function FeeModal({ visit, fees, currency, onClose, onSave }: { visit: Visit; fees: Fee[]; currency: string; onClose: () => void; onSave: (amount: number, method: string) => Promise<void> }) {
  const priced = fees.filter((f) => f.fee !== null);
  const [amount, setAmount] = useState(String(visit.fee || priced[0]?.fee || ""));
  const [method, setMethod] = useState("cash");
  const [saving, setSaving] = useState(false);
  const n = Number(amount);
  const valid = method === "free" || (amount.trim() !== "" && Number.isInteger(n) && n >= 0);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Fee from ${visit.name}`}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Back</Button>
        <Button loading={saving} disabled={!valid} onClick={async () => { setSaving(true); await onSave(method === "free" ? 0 : n, method); setSaving(false); }}>Save fee</Button>
      </>}
    >
      <div className="flex flex-col gap-4 pb-2">
        {priced.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {priced.map((f) => (
              <button key={f.id} type="button" onClick={() => { setAmount(String(f.fee)); if (method === "free") setMethod("cash"); }}
                className={`rounded-10 border px-3 py-2 text-left text-label-3 ${Number(amount) === f.fee ? "border-border-brand bg-background-selected text-text-primary" : "border-border-secondary text-text-secondary hover:bg-background-hover"}`}>
                {f.name} · {currency}{f.fee}
              </button>
            ))}
          </div>
        )}
        <SegmentedControl label="Paid by" value={method} onChange={setMethod} fullWidth segments={[
          { value: "cash", label: "Cash" }, { value: "bkash", label: "bKash" }, { value: "nagad", label: "Nagad" }, { value: "free", label: "Free" },
        ]} />
        {method !== "free" && <TextInput label={`Amount (${currency})`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />}
      </div>
    </Modal>
  );
}

function WalkInModal({ onClose, onSave }: { onClose: () => void; onSave: (b: { name: string; phone: string; age: string; gender: string }) => Promise<void> }) {
  const [b, setB] = useState({ name: "", phone: "", age: "", gender: "" });
  const [saving, setSaving] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title="Add a walk-in"
      description="They go on today's list as waiting."
      footer={<>
        <Button variant="secondary" onClick={onClose}>Back</Button>
        <Button loading={saving} disabled={!b.name.trim() || b.phone.replace(/\D/g, "").length < 11} onClick={async () => { setSaving(true); await onSave(b); setSaving(false); }}>Add to list</Button>
      </>}
    >
      <div className="grid gap-4 pb-2 sm:grid-cols-2">
        <TextInput label="Name" value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} autoFocus />
        <TextInput label="Mobile number" inputMode="tel" placeholder="01XXXXXXXXX" value={b.phone} onChange={(e) => setB({ ...b, phone: e.target.value })} />
        <TextInput label="Age" optional inputMode="numeric" value={b.age} onChange={(e) => setB({ ...b, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
        <SegmentedControl label="Sex" value={b.gender} onChange={(v) => setB({ ...b, gender: v })} segments={[
          { value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" },
        ]} />
      </div>
    </Modal>
  );
}
