"use client";
// Practice numbers at a glance: KPI tiles with the change against the
// previous period, revenue over time, how visits ended, what was diagnosed and
// prescribed most, and every paid visit (exportable).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Download, Minus, Plus, Table2, Trash2 } from "lucide-react";
import { Button, EmptyState, Modal, PageHeader, SegmentedControl, Select, SkeletonPattern, TextInput, useToast } from "@/components/ds";
import { cx } from "@/lib/cx";
import { addDays, fullDate, isoDate, money } from "@/lib/doctor/format";
import { useDoctor } from "../DoctorContext";

type Row = { id: string; date: string; time: string; status: string; fee: number; paid?: boolean; method?: string | null; walk_in: boolean; patient_id: string | null; name: string; code: string | null };
type Cost = { id: string; date: string; category: string; note: string | null; amount: number };
type Data = { visits: Row[]; prescriptions: { diagnosis: string | null; medicines: string[] }[]; firstVisits: string[]; full?: boolean; costs?: Cost[] };
const EMPTY: Data = { visits: [], prescriptions: [], firstVisits: [], costs: [] };

const PERIODS = [
  { value: "7", label: "7 days", days: 7 },
  { value: "30", label: "30 days", days: 30 },
  { value: "90", label: "90 days", days: 90 },
  { value: "365", label: "12 months", days: 365 },
];

function period(value: string) {
  const days = PERIODS.find((p) => p.value === value)?.days ?? 30;
  const to = isoDate();
  const from = addDays(to, -(days - 1));
  const prevFrom = addDays(from, -days);
  return { days, from, to, prevFrom, prevTo: addDays(from, -1) };
}

function summarise(rows: Row[], firstVisits: string[], from: string, to: string, costs: Cost[] = []) {
  const inRange = rows.filter((r) => r.date >= from && r.date <= to);
  const seen = inRange.filter((r) => r.status === "checked-out");
  // Money taken: fees the desk recorded, and finished visits.
  const done = inRange.filter((r) => r.paid || r.status === "checked-out");
  const revenue = done.reduce((s, r) => s + (r.fee || 0), 0);
  const spent = costs.filter((c) => c.date >= from && c.date <= to).reduce((s, c) => s + c.amount, 0);
  const past = inRange.filter((r) => r.date < isoDate() || r.status === "checked-out" || r.status === "no-show");
  const noShow = past.filter((r) => r.status === "no-show").length;
  const decided = past.filter((r) => r.status !== "cancelled").length;
  return {
    rows: inRange,
    done,
    seen: seen.length,
    revenue,
    spent,
    kept: revenue - spent,
    avg: done.length ? revenue / done.length : 0,
    fresh: firstVisits.filter((d) => d >= from && d <= to).length,
    noShowRate: decided ? noShow / decided : 0,
  };
}

function Delta({ now, before, invert, format }: { now: number; before: number; invert?: boolean; format?: (n: number) => string }) {
  if (!before && !now) return <span className="text-body-3 text-text-tertiary">No data before</span>;
  if (!before) return <span className="text-body-3 text-text-tertiary">New this period</span>;
  const change = (now - before) / before;
  const flat = Math.abs(change) < 0.005;
  const up = change > 0;
  const good = flat ? null : invert ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 text-body-3 text-text-secondary">
      <Icon size={14} aria-hidden className={good === null ? "text-icon-tertiary" : good ? "text-status-success-base" : "text-status-error-base"} />
      {flat ? "Same as" : `${Math.abs(Math.round(change * 100))}% ${up ? "more" : "less"} than`} previous {format ? `(${format(before)})` : `(${before})`}
    </span>
  );
}

function Tile({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-border-tertiary bg-background-primary p-4">
      <p className="text-label-4 text-text-secondary">{label}</p>
      <p className="mt-1 text-h4 font-semibold text-text-primary">{value}</p>
      <div className="mt-1 min-h-5">{children}</div>
    </div>
  );
}

function RankList({ title, items, empty }: { title: string; items: [string, number][]; empty: string }) {
  const max = Math.max(1, ...items.map(([, n]) => n));
  return (
    <section className="rounded-card border border-border-tertiary bg-background-primary p-4 md:p-5">
      <h2 className="mb-3 text-label-2 font-semibold text-text-primary">{title}</h2>
      {items.length === 0 ? (
        <p className="py-4 text-body-2 text-text-secondary">{empty}</p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {items.map(([name, n]) => (
            <li key={name}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-body-2 text-text-primary">{name}</span>
                <span className="text-label-3 font-medium tabular-nums text-text-primary">{n}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-4 bg-background-tertiary">
                <div className="h-full rounded-4 bg-brand-base" style={{ width: `${(n / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Revenue per day (or per month for 12 months). One series, one hue. */
function RevenueChart({ buckets, symbol }: { buckets: { key: string; label: string; short: string; revenue: number; visits: number }[]; symbol: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...buckets.map((b) => b.revenue));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const H = 180;
  const total = buckets.reduce((s, b) => s + b.revenue, 0);
  const labelEvery = Math.ceil(buckets.length / 8);

  return (
    <section className="rounded-card border border-border-tertiary bg-background-primary p-4 md:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-label-2 font-semibold text-text-primary">Revenue</h2>
          <p className="text-body-3 text-text-secondary">From completed visits · {money(total, symbol)} in total</p>
        </div>
        <Button size="xs" variant="ghost" leftIcon={<Table2 size={14} aria-hidden />} onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? "Chart" : "Table"}
        </Button>
      </div>

      {table ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-body-2">
            <thead className="sticky top-0 bg-background-primary text-left text-label-4 text-text-secondary">
              <tr><th className="py-1.5 font-medium">Period</th><th className="py-1.5 text-right font-medium">Visits</th><th className="py-1.5 text-right font-medium">Revenue</th></tr>
            </thead>
            <tbody>
              {buckets.map((b) => (
                <tr key={b.key} className="border-t border-border-tertiary">
                  <td className="py-1.5 text-text-primary">{b.label}</td>
                  <td className="py-1.5 text-right tabular-nums text-text-primary">{b.visits}</td>
                  <td className="py-1.5 text-right tabular-nums text-text-primary">{money(b.revenue, symbol)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative flex gap-2">
          {/* y axis */}
          <div className="relative w-12 shrink-0" style={{ height: H }} aria-hidden>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2 text-tiny tabular-nums text-text-tertiary" style={{ top: H - (t / top) * H }}>
                {compact(t)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: H }} onMouseLeave={() => setHover(null)}>
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 h-px bg-border-tertiary" style={{ top: H - (t / top) * H }} aria-hidden />
              ))}
              <div className="absolute inset-0 flex items-end" role="img" aria-label={`Revenue per ${buckets.length > 31 ? "month" : "day"}: ${money(total, symbol)} in total. Use the Table button for every value.`}>
                {buckets.map((b, i) => (
                  <div
                    key={b.key}
                    className="flex h-full flex-1 items-end justify-center px-px"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    tabIndex={0}
                    aria-label={`${b.label}: ${money(b.revenue, symbol)}, ${b.visits} visits`}
                  >
                    <div
                      className={cx("w-full max-w-6 rounded-t-4 transition-colors", hover === i ? "bg-brand-dark" : "bg-brand-base", b.revenue === 0 && "bg-transparent")}
                      style={{ height: b.revenue ? Math.max(2, (b.revenue / top) * H) : 0 }}
                    />
                  </div>
                ))}
              </div>
              {hover !== null && (
                <div
                  className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-10 border border-border-tertiary bg-background-primary px-3 py-2 shadow-layered-tooltip"
                  style={{ left: `${((hover + 0.5) / buckets.length) * 100}%`, bottom: Math.min(H - 40, (buckets[hover].revenue / top) * H + 8) }}
                >
                  <p className="whitespace-nowrap text-label-4 text-text-secondary">{buckets[hover].label}</p>
                  <p className="whitespace-nowrap text-label-3 font-semibold text-text-primary">{money(buckets[hover].revenue, symbol)}</p>
                  <p className="whitespace-nowrap text-body-3 text-text-secondary">{buckets[hover].visits} visit{buckets[hover].visits === 1 ? "" : "s"}</p>
                </div>
              )}
            </div>
            <div className="relative mt-1.5 h-4" aria-hidden>
              {buckets.map((b, i) =>
                i % labelEvery === 0 ? (
                  <span key={b.key} className="absolute -translate-x-1/2 whitespace-nowrap text-tiny text-text-tertiary" style={{ left: `${((i + 0.5) / buckets.length) * 100}%` }}>
                    {b.short}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function niceStep(max: number) {
  const raw = max / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}
function compact(n: number) {
  if (n >= 100000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k`;
  return String(n);
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short" });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

export function Reports() {
  const { symbol } = useDoctor();
  const [value, setValue] = useState("30");
  const [data, setData] = useState<Data | null>(null);
  const [showAll, setShowAll] = useState(false);
  const p = useMemo(() => period(value), [value]);

  useEffect(() => {
    let live = true;
    fetch(`/api/doctor/reports?from=${p.from}&to=${p.to}&prevFrom=${p.prevFrom}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && setData(j ?? EMPTY))
      .catch(() => live && setData(EMPTY));
    return () => {
      live = false;
    };
  }, [p]);

  const view = useMemo(() => {
    if (!data) return null;
    const now = summarise(data.visits, data.firstVisits, p.from, p.to, data.costs);
    const before = summarise(data.visits, data.firstVisits, p.prevFrom, p.prevTo, data.costs);

    // Buckets: days, or months for the 12-month view.
    const monthly = p.days > 90;
    const buckets: { key: string; label: string; short: string; revenue: number; visits: number }[] = [];
    if (monthly) {
      const [y, m] = p.to.split("-").map(Number);
      for (let i = 11; i >= 0; i--) {
        const d = new Date(y, m - 1 - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        buckets.push({ key, label: `${MONTH.format(d)} ${d.getFullYear()}`, short: MONTH.format(d), revenue: 0, visits: 0 });
      }
    } else {
      for (let i = 0; i < p.days; i++) {
        const key = addDays(p.from, i);
        const [y, m, d] = key.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        buckets.push({ key, label: fullDate(key), short: DAY.format(dt), revenue: 0, visits: 0 });
      }
    }
    const index = new Map(buckets.map((b, i) => [b.key, i]));
    for (const r of now.done) {
      const i = index.get(monthly ? r.date.slice(0, 7) : r.date);
      if (i !== undefined) {
        buckets[i].revenue += r.fee || 0;
        buckets[i].visits++;
      }
    }

    const count = (list: string[]) => {
      const m = new Map<string, number>();
      for (const raw of list) {
        const k = raw.trim();
        if (!k) continue;
        const key = k[0].toUpperCase() + k.slice(1);
        m.set(key, (m.get(key) ?? 0) + 1);
      }
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    };
    const diagnoses = count(data.prescriptions.map((r) => r.diagnosis ?? ""));
    const medicines = count(data.prescriptions.flatMap((r) => r.medicines));

    const outcome: [string, number][] = [
      ["Seen", now.rows.filter((r) => r.status === "checked-out").length],
      ["Still booked or waiting", now.rows.filter((r) => ["scheduled", "checked-in", "in-consultation"].includes(r.status)).length],
      ["No-show", now.rows.filter((r) => r.status === "no-show").length],
      ["Cancelled", now.rows.filter((r) => r.status === "cancelled").length],
    ];
    const walkIns = now.rows.filter((r) => r.walk_in).length;

    return { now, before, buckets, diagnoses, medicines, outcome, walkIns };
  }, [data, p]);

  function exportCsv() {
    if (!view) return;
    const head = ["Date", "Time", "Patient", "Patient ID", "Type", "Fee"];
    const lines = view.now.done.map((r) => [r.date, r.time, r.name, r.code ?? "", r.walk_in ? "Walk-in" : "Booked", String(r.fee || 0)]);
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `visits-${p.from}-to-${p.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const paid = view ? [...view.now.done].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)) : [];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 md:px-8 md:py-8">
      <PageHeader
        title="Reports"
        description={`${fullDate(p.from)} – ${fullDate(p.to)}, compared with the ${p.days} days before.`}
        hideTitleOnMobile={false}
        actions={<Button size="sm" variant="secondary" leftIcon={<Download size={16} aria-hidden />} onClick={exportCsv} disabled={!view?.now.done.length}>Export CSV</Button>}
      />
      <div className="mb-5 overflow-x-auto">
        <SegmentedControl label="Period" size="sm" value={value} onChange={(v) => { setData(null); setValue(v); setShowAll(false); }} segments={PERIODS.map(({ value, label }) => ({ value, label }))} />
      </div>

      {!view ? (
        <SkeletonPattern type="kpi-tile" count={4} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile label="Patients seen" value={String(view.now.seen)}><Delta now={view.now.seen} before={view.before.seen} /></Tile>
            <Tile label="Revenue" value={money(view.now.revenue, symbol)}><Delta now={view.now.revenue} before={view.before.revenue} format={(n) => money(n, symbol)} /></Tile>
            <Tile label="Average fee" value={money(view.now.avg, symbol)}><Delta now={view.now.avg} before={view.before.avg} format={(n) => money(n, symbol)} /></Tile>
            <Tile label="New patients" value={String(view.now.fresh)}><Delta now={view.now.fresh} before={view.before.fresh} /></Tile>
            <Tile label="No-show rate" value={`${Math.round(view.now.noShowRate * 100)}%`}>
              <Delta now={view.now.noShowRate} before={view.before.noShowRate} invert format={(n) => `${Math.round(n * 100)}%`} />
            </Tile>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <RevenueChart buckets={view.buckets} symbol={symbol} />
            <section className="rounded-card border border-border-tertiary bg-background-primary p-4 md:p-5">
              <h2 className="text-label-2 font-semibold text-text-primary">How visits ended</h2>
              <p className="mb-3 text-body-3 text-text-secondary">{view.now.rows.length} visits · {view.walkIns} walk-in{view.walkIns === 1 ? "" : "s"}</p>
              <ul className="flex flex-col gap-3">
                {view.outcome.map(([label, n]) => {
                  const share = view.now.rows.length ? n / view.now.rows.length : 0;
                  return (
                    <li key={label}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-body-2 text-text-primary">{label}</span>
                        <span className="text-label-3 font-medium tabular-nums text-text-primary">{n} <span className="font-normal text-text-secondary">· {Math.round(share * 100)}%</span></span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-4 bg-background-tertiary">
                        <div className="h-full rounded-4 bg-brand-base" style={{ width: `${share * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          <Costs
            full={!!data?.full}
            from={p.from}
            to={p.to}
            costs={(data?.costs ?? []).filter((c) => c.date >= p.from && c.date <= p.to)}
            revenue={view.now.revenue}
            spent={view.now.spent}
            keptBefore={view.before.kept}
            symbol={symbol}
            onAdded={(c) => setData((d) => (d ? { ...d, costs: [c, ...(d.costs ?? [])] } : d))}
            onDeleted={(id) => setData((d) => (d ? { ...d, costs: (d.costs ?? []).filter((c) => c.id !== id) } : d))}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <RankList title="Top diagnoses" items={view.diagnoses} empty="Diagnoses you write show up here." />
            <RankList title="Most prescribed" items={view.medicines} empty="Medicines you prescribe show up here." />
          </div>

          <section className="overflow-hidden rounded-card border border-border-tertiary bg-background-primary">
            <div className="flex items-center justify-between border-b border-border-tertiary px-4 py-3 md:px-5">
              <h2 className="text-label-2 font-semibold text-text-primary">Fees taken</h2>
              <span className="text-body-3 text-text-secondary">{paid.length} · {money(view.now.revenue, symbol)}</span>
            </div>
            {paid.length === 0 ? (
              <EmptyState size="compact" type="no-data" title="No fees taken in this period" />
            ) : (
              <>
                <table className="w-full text-body-2">
                  <thead className="bg-background-secondary text-left text-tiny font-semibold uppercase tracking-wide text-text-tertiary">
                    <tr>
                      <th className="px-4 py-2 font-semibold md:px-5">Date</th>
                      <th className="px-2 py-2 font-semibold">Patient</th>
                      <th className="hidden px-2 py-2 font-semibold sm:table-cell">Type</th>
                      <th className="px-4 py-2 text-right font-semibold md:px-5">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(showAll ? paid : paid.slice(0, 12)).map((r) => (
                      <tr key={r.id} className="border-t border-border-tertiary">
                        <td className="whitespace-nowrap px-4 py-2.5 text-text-secondary md:px-5">{fullDate(r.date)}<span className="hidden text-text-tertiary sm:inline"> · {r.time}</span></td>
                        <td className="px-2 py-2.5">
                          {r.patient_id ? (
                            <Link href={`/doctor?patient=${r.patient_id}`} className="font-medium text-text-primary hover:text-text-brand">{r.name}</Link>
                          ) : (
                            <span className="font-medium text-text-primary">{r.name}</span>
                          )}
                          {r.code && <span className="ml-2 font-mono text-label-4 text-text-tertiary">{r.code}</span>}
                        </td>
                        <td className="hidden px-2 py-2.5 text-text-secondary sm:table-cell">{r.walk_in ? "Walk-in" : "Booked"}{r.method && r.method !== "cash" ? ` · ${METHOD_NAME[r.method] ?? r.method}` : ""}</td>
                        <td className="px-4 py-2.5 text-right font-medium tabular-nums text-text-primary md:px-5">{money(r.fee, symbol)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {paid.length > 12 && (
                  <div className="border-t border-border-tertiary px-4 py-2 text-center">
                    <Button size="xs" variant="ghost" onClick={() => setShowAll((s) => !s)}>{showAll ? "Show fewer" : `Show all ${paid.length}`}</Button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

const METHOD_NAME: Record<string, string> = { bkash: "bKash", nagad: "Nagad", free: "Free" };
const COST_KINDS = [
  { value: "rent", label: "Chamber rent" },
  { value: "staff", label: "Staff pay" },
  { value: "supplies", label: "Supplies and medicine" },
  { value: "bills", label: "Bills (power, internet, phone)" },
  { value: "other", label: "Other" },
];
const kindName = (k: string) => COST_KINDS.find((c) => c.value === k)?.label ?? k;

function Costs({ full, from, to, costs, revenue, spent, keptBefore, symbol, onAdded, onDeleted }: {
  full: boolean; from: string; to: string; costs: Cost[]; revenue: number; spent: number; keptBefore: number; symbol: string;
  onAdded: (c: Cost) => void; onDeleted: (id: string) => void;
}) {
  const { show } = useToast();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ date: isoDate(), category: "rent", note: "", amount: "" });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const kept = revenue - spent;

  async function save() {
    setSaving(true);
    const r = await fetch("/api/doctor/costs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, amount: Number(form.amount) }) });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't save. Try again." }); return; }
    if (j.cost.date >= from && j.cost.date <= to) onAdded(j.cost);
    else show({ status: "info", title: "Saved", description: "It's outside the period you're looking at." });
    setAdding(false);
    setForm({ date: isoDate(), category: form.category, note: "", amount: "" });
  }

  async function remove(id: string) {
    setDeleting(id);
    const r = await fetch(`/api/doctor/costs?id=${id}`, { method: "DELETE" });
    setDeleting(null);
    if (!r.ok) { show({ status: "error", title: "Couldn't delete. Try again." }); return; }
    onDeleted(id);
  }

  return (
    <section className="rounded-card border border-border-tertiary bg-background-primary p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-label-2 font-semibold text-text-primary">What you kept</h2>
          <p className="text-body-3 text-text-secondary">Fees taken, less the chamber&apos;s costs you add here.</p>
        </div>
        <Button size="sm" variant="secondary" leftIcon={<Plus size={16} aria-hidden />} disabled={!full} onClick={() => setAdding(true)}>Add a cost</Button>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div><dt className="text-label-4 text-text-secondary">Fees taken</dt><dd className="mt-1 text-h5 font-semibold tabular-nums text-text-primary">{money(revenue, symbol)}</dd></div>
        <div><dt className="text-label-4 text-text-secondary">Costs</dt><dd className="mt-1 text-h5 font-semibold tabular-nums text-text-primary">{money(spent, symbol)}</dd></div>
        <div>
          <dt className="text-label-4 text-text-secondary">Kept</dt>
          <dd className={cx("mt-1 text-h5 font-semibold tabular-nums", kept < 0 ? "text-status-error-dark" : "text-text-primary")}>{money(kept, symbol)}</dd>
          <dd className="mt-0.5"><Delta now={kept} before={keptBefore} format={(n) => money(n, symbol)} /></dd>
        </div>
      </dl>
      {!full ? (
        <p className="mt-4 text-body-3 text-text-tertiary">Adding costs opens after the database update.</p>
      ) : costs.length > 0 ? (
        <ul className="mt-4 divide-y divide-border-tertiary border-t border-border-tertiary">
          {costs.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-body-2 text-text-primary">{kindName(c.category)}{c.note ? <span className="text-text-secondary"> · {c.note}</span> : null}</p>
                <p className="text-body-3 text-text-tertiary">{fullDate(c.date)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-label-3 font-medium tabular-nums text-text-primary">{money(c.amount, symbol)}</span>
                <Button size="xs" variant="ghost" iconOnly label="Delete cost" leftIcon={<Trash2 size={14} />} loading={deleting === c.id} onClick={() => remove(c.id)} />
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a cost"
        description="Only you see this. It's taken off your fees in Reports."
        footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Back</Button>
          <Button loading={saving} disabled={!form.amount || Number(form.amount) <= 0} onClick={save}>Save cost</Button>
        </>}
      >
        <div className="grid gap-4 pb-2 sm:grid-cols-2">
          <Select label="For" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} options={COST_KINDS} />
          <TextInput label={`Amount (${symbol})`} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} />
          <TextInput label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <TextInput label="Note" optional value={form.note} maxLength={120} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="December rent" />
        </div>
      </Modal>
    </section>
  );
}
