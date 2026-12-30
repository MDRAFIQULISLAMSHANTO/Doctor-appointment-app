"use client";
// Practice numbers at a glance: KPI tiles with the change against the
// previous period, revenue over time, how visits ended, what was diagnosed and
// prescribed most, and every paid visit (exportable).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Download, Minus, Plus, Table2, Trash2 } from "lucide-react";
import { Button, EmptyState, Modal, PageHeader, SegmentedControl, Select, SkeletonPattern, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { addDays, dateText, isoDate, moneyText } from "@/lib/doctor/format";
import { dayMonth, digits, monthName, time as timeText } from "@/lib/i18n";
import { useDoctor } from "../DoctorContext";

type Row = { id: string; date: string; time: string; status: string; fee: number; paid?: boolean; method?: string | null; walk_in: boolean; patient_id: string | null; name: string; code: string | null };
type Cost = { id: string; date: string; category: string; note: string | null; amount: number };
type Data = { visits: Row[]; prescriptions: { diagnosis: string | null; medicines: string[] }[]; firstVisits: string[]; full?: boolean; costs?: Cost[] };
const EMPTY: Data = { visits: [], prescriptions: [], firstVisits: [], costs: [] };

const PERIODS = [
  { value: "7", label: "7 days", bn: "৭ দিন", days: 7 },
  { value: "30", label: "30 days", bn: "৩০ দিন", days: 30 },
  { value: "90", label: "90 days", bn: "৯০ দিন", days: 90 },
  { value: "365", label: "12 months", bn: "১২ মাস", days: 365 },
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
  const { t, lang } = useLang();
  if (!before && !now) return <span className="text-body-3 text-text-tertiary">{t("No data before", "আগের তথ্য নেই")}</span>;
  if (!before) return <span className="text-body-3 text-text-tertiary">{t("New this period", "এবারই প্রথম")}</span>;
  const change = (now - before) / before;
  const flat = Math.abs(change) < 0.005;
  const up = change > 0;
  const good = flat ? null : invert ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 text-body-3 text-text-secondary">
      <Icon size={14} aria-hidden className={good === null ? "text-icon-tertiary" : good ? "text-status-success-base" : "text-status-error-base"} />
      {flat ? t("Same as previous", "আগের মতোই") : t(`${Math.abs(Math.round(change * 100))}% ${up ? "more" : "less"} than previous`, `আগের চেয়ে ${digits(lang, Math.abs(Math.round(change * 100)))}% ${up ? "বেশি" : "কম"}`)} ({format ? format(before) : digits(lang, before)})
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
  const { lang } = useLang();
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
                <span className="text-label-3 font-medium tabular-nums text-text-primary">{digits(lang, n)}</span>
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
  const { t, lang } = useLang();
  const visitsText = (n: number) => t(`${n} visit${n === 1 ? "" : "s"}`, `${digits(lang, n)}টি ভিজিট`);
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
          <h2 className="text-label-2 font-semibold text-text-primary">{t("Revenue", "আয়")}</h2>
          <p className="text-body-3 text-text-secondary">{t(`From completed visits · ${moneyText(lang, total, symbol)} in total`, `শেষ হওয়া ভিজিট থেকে · মোট ${moneyText(lang, total, symbol)}`)}</p>
        </div>
        <Button size="xs" variant="ghost" leftIcon={<Table2 size={14} aria-hidden />} onClick={() => setTable((v) => !v)} aria-pressed={table}>
          {table ? t("Chart", "চার্ট") : t("Table", "টেবিল")}
        </Button>
      </div>

      {table ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-body-2">
            <thead className="sticky top-0 bg-background-primary text-left text-label-4 text-text-secondary">
              <tr><th className="py-1.5 font-medium">{t("Period", "সময়কাল")}</th><th className="py-1.5 text-right font-medium">{t("Visits", "ভিজিট")}</th><th className="py-1.5 text-right font-medium">{t("Revenue", "আয়")}</th></tr>
            </thead>
            <tbody>
              {buckets.map((b) => (
                <tr key={b.key} className="border-t border-border-tertiary">
                  <td className="py-1.5 text-text-primary">{b.label}</td>
                  <td className="py-1.5 text-right tabular-nums text-text-primary">{digits(lang, b.visits)}</td>
                  <td className="py-1.5 text-right tabular-nums text-text-primary">{moneyText(lang, b.revenue, symbol)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative flex gap-2">
          {/* y axis */}
          <div className="relative w-12 shrink-0" style={{ height: H }} aria-hidden>
            {ticks.map((v) => (
              <span key={v} className="absolute right-0 -translate-y-1/2 text-tiny tabular-nums text-text-tertiary" style={{ top: H - (v / top) * H }}>
                {digits(lang, compact(v))}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: H }} onMouseLeave={() => setHover(null)}>
              {ticks.map((v) => (
                <div key={v} className="absolute inset-x-0 h-px bg-border-tertiary" style={{ top: H - (v / top) * H }} aria-hidden />
              ))}
              <div className="absolute inset-0 flex items-end" role="img" aria-label={t(`Revenue: ${moneyText(lang, total, symbol)} in total. Use the Table button for every value.`, `আয়: মোট ${moneyText(lang, total, symbol)}। সব সংখ্যা দেখতে টেবিল বোতাম চাপুন।`)}>
                {buckets.map((b, i) => (
                  <div
                    key={b.key}
                    className="flex h-full flex-1 items-end justify-center px-px"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    tabIndex={0}
                    aria-label={`${b.label}: ${moneyText(lang, b.revenue, symbol)}, ${visitsText(b.visits)}`}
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
                  <p className="whitespace-nowrap text-label-3 font-semibold text-text-primary">{moneyText(lang, buckets[hover].revenue, symbol)}</p>
                  <p className="whitespace-nowrap text-body-3 text-text-secondary">{visitsText(buckets[hover].visits)}</p>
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

export function Reports() {
  const { symbol } = useDoctor();
  const { t, lang } = useLang();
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
        const month = monthName(lang, `${key}-01`);
        buckets.push({ key, label: `${month} ${digits(lang, d.getFullYear())}`, short: lang === "bn" ? month : month.slice(0, 3), revenue: 0, visits: 0 });
      }
    } else {
      for (let i = 0; i < p.days; i++) {
        const key = addDays(p.from, i);
        buckets.push({ key, label: dateText(lang, key), short: lang === "bn" ? digits(lang, `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`) : dayMonth(lang, key), revenue: 0, visits: 0 });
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
      [t("Seen", "দেখা হয়েছে"), now.rows.filter((r) => r.status === "checked-out").length],
      [t("Still booked or waiting", "বুক করা বা অপেক্ষায়"), now.rows.filter((r) => ["scheduled", "checked-in", "in-consultation"].includes(r.status)).length],
      [t("No-show", "আসেননি"), now.rows.filter((r) => r.status === "no-show").length],
      [t("Cancelled", "বাতিল"), now.rows.filter((r) => r.status === "cancelled").length],
    ];
    const walkIns = now.rows.filter((r) => r.walk_in).length;

    return { now, before, buckets, diagnoses, medicines, outcome, walkIns };
  }, [data, p, t, lang]);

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
        title={t("Reports", "রিপোর্ট")}
        description={t(`${dateText(lang, p.from)} – ${dateText(lang, p.to)}, compared with the ${p.days} days before.`, `${dateText(lang, p.from)} – ${dateText(lang, p.to)}, আগের ${digits(lang, p.days)} দিনের সাথে তুলনা।`)}
        hideTitleOnMobile={false}
        actions={<Button size="sm" variant="secondary" leftIcon={<Download size={16} aria-hidden />} onClick={exportCsv} disabled={!view?.now.done.length}>{t("Export CSV", "CSV নামান")}</Button>}
      />
      <div className="mb-5 overflow-x-auto">
        <SegmentedControl label={t("Period", "সময়কাল")} size="sm" value={value} onChange={(v) => { setData(null); setValue(v); setShowAll(false); }} segments={PERIODS.map(({ value, label, bn }) => ({ value, label: lang === "bn" ? bn : label }))} />
      </div>

      {!view ? (
        <SkeletonPattern type="kpi-tile" count={4} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile label={t("Patients seen", "রোগী দেখা")} value={digits(lang, view.now.seen)}><Delta now={view.now.seen} before={view.before.seen} /></Tile>
            <Tile label={t("Revenue", "আয়")} value={moneyText(lang, view.now.revenue, symbol)}><Delta now={view.now.revenue} before={view.before.revenue} format={(n) => moneyText(lang, n, symbol)} /></Tile>
            <Tile label={t("Average fee", "গড় ফি")} value={moneyText(lang, view.now.avg, symbol)}><Delta now={view.now.avg} before={view.before.avg} format={(n) => moneyText(lang, n, symbol)} /></Tile>
            <Tile label={t("New patients", "নতুন রোগী")} value={digits(lang, view.now.fresh)}><Delta now={view.now.fresh} before={view.before.fresh} /></Tile>
            <Tile label={t("No-show rate", "না আসার হার")} value={digits(lang, `${Math.round(view.now.noShowRate * 100)}%`)}>
              <Delta now={view.now.noShowRate} before={view.before.noShowRate} invert format={(n) => digits(lang, `${Math.round(n * 100)}%`)} />
            </Tile>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <RevenueChart buckets={view.buckets} symbol={symbol} />
            <section className="rounded-card border border-border-tertiary bg-background-primary p-4 md:p-5">
              <h2 className="text-label-2 font-semibold text-text-primary">{t("How visits ended", "ভিজিটের ফল")}</h2>
              <p className="mb-3 text-body-3 text-text-secondary">{t(`${view.now.rows.length} visits · ${view.walkIns} walk-in${view.walkIns === 1 ? "" : "s"}`, `${digits(lang, view.now.rows.length)}টি ভিজিট · ${digits(lang, view.walkIns)} জন সরাসরি এসেছেন`)}</p>
              <ul className="flex flex-col gap-3">
                {view.outcome.map(([label, n]) => {
                  const share = view.now.rows.length ? n / view.now.rows.length : 0;
                  return (
                    <li key={label}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-body-2 text-text-primary">{label}</span>
                        <span className="text-label-3 font-medium tabular-nums text-text-primary">{digits(lang, n)} <span className="font-normal text-text-secondary">· {digits(lang, Math.round(share * 100))}%</span></span>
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
            <RankList title={t("Top diagnoses", "বেশি পাওয়া রোগ")} items={view.diagnoses} empty={t("Diagnoses you write show up here.", "আপনার লেখা রোগের নাম এখানে দেখাবে।")} />
            <RankList title={t("Most prescribed", "বেশি দেওয়া ওষুধ")} items={view.medicines} empty={t("Medicines you prescribe show up here.", "আপনার দেওয়া ওষুধ এখানে দেখাবে।")} />
          </div>

          <section className="overflow-hidden rounded-card border border-border-tertiary bg-background-primary">
            <div className="flex items-center justify-between border-b border-border-tertiary px-4 py-3 md:px-5">
              <h2 className="text-label-2 font-semibold text-text-primary">{t("Fees taken", "নেওয়া ফি")}</h2>
              <span className="text-body-3 text-text-secondary">{digits(lang, paid.length)} · {moneyText(lang, view.now.revenue, symbol)}</span>
            </div>
            {paid.length === 0 ? (
              <EmptyState size="compact" type="no-data" title={t("No fees taken in this period", "এই সময়ে কোনো ফি নেওয়া হয়নি")} />
            ) : (
              <>
                <table className="w-full text-body-2">
                  <thead className="bg-background-secondary text-left text-tiny font-semibold uppercase tracking-wide text-text-tertiary">
                    <tr>
                      <th className="px-4 py-2 font-semibold md:px-5">{t("Date", "তারিখ")}</th>
                      <th className="px-2 py-2 font-semibold">{t("Patient", "রোগী")}</th>
                      <th className="hidden px-2 py-2 font-semibold sm:table-cell">{t("Type", "ধরন")}</th>
                      <th className="px-4 py-2 text-right font-semibold md:px-5">{t("Fee", "ফি")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(showAll ? paid : paid.slice(0, 12)).map((r) => (
                      <tr key={r.id} className="border-t border-border-tertiary">
                        <td className="whitespace-nowrap px-4 py-2.5 text-text-secondary md:px-5">{dateText(lang, r.date)}<span className="hidden text-text-tertiary sm:inline"> · {timeText(lang, r.time)}</span></td>
                        <td className="px-2 py-2.5">
                          {r.patient_id ? (
                            <Link href={`/doctor?patient=${r.patient_id}`} className="font-medium text-text-primary hover:text-text-brand">{r.name}</Link>
                          ) : (
                            <span className="font-medium text-text-primary">{r.name}</span>
                          )}
                          {r.code && <span className="ml-2 font-mono text-label-4 text-text-tertiary">{r.code}</span>}
                        </td>
                        <td className="hidden px-2 py-2.5 text-text-secondary sm:table-cell">{r.walk_in ? t("Walk-in", "সরাসরি") : t("Booked", "বুক করা")}{r.method && r.method !== "cash" ? ` · ${(r.method === "free" ? t("Free", "বিনামূল্যে") : METHOD_NAME[r.method] ?? r.method)}` : ""}</td>
                        <td className="px-4 py-2.5 text-right font-medium tabular-nums text-text-primary md:px-5">{moneyText(lang, r.fee, symbol)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {paid.length > 12 && (
                  <div className="border-t border-border-tertiary px-4 py-2 text-center">
                    <Button size="xs" variant="ghost" onClick={() => setShowAll((s) => !s)}>{showAll ? t("Show fewer", "কম দেখুন") : t(`Show all ${paid.length}`, `সব ${digits(lang, paid.length)}টি দেখুন`)}</Button>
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

const METHOD_NAME: Record<string, string> = { bkash: "bKash", nagad: "Nagad" };
const COST_KINDS = [
  { value: "rent", label: "Chamber rent", bn: "চেম্বার ভাড়া" },
  { value: "staff", label: "Staff pay", bn: "কর্মীর বেতন" },
  { value: "supplies", label: "Supplies and medicine", bn: "জিনিসপত্র ও ওষুধ" },
  { value: "bills", label: "Bills (power, internet, phone)", bn: "বিল (বিদ্যুৎ, ইন্টারনেট, ফোন)" },
  { value: "other", label: "Other", bn: "অন্যান্য" },
];

function Costs({ full, from, to, costs, revenue, spent, keptBefore, symbol, onAdded, onDeleted }: {
  full: boolean; from: string; to: string; costs: Cost[]; revenue: number; spent: number; keptBefore: number; symbol: string;
  onAdded: (c: Cost) => void; onDeleted: (id: string) => void;
}) {
  const { t, lang } = useLang();
  const kinds = COST_KINDS.map((k) => ({ value: k.value, label: lang === "bn" ? k.bn : k.label }));
  const kindName = (k: string) => kinds.find((c) => c.value === k)?.label ?? k;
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
    if (!r.ok) { show({ status: "error", title: j.error || t("Couldn't save. Try again.", "রাখা যায়নি। আবার চেষ্টা করুন।") }); return; }
    if (j.cost.date >= from && j.cost.date <= to) onAdded(j.cost);
    else show({ status: "info", title: t("Saved", "রাখা হয়েছে"), description: t("It's outside the period you're looking at.", "এটি এখন দেখা সময়কালের বাইরে।") });
    setAdding(false);
    setForm({ date: isoDate(), category: form.category, note: "", amount: "" });
  }

  async function remove(id: string) {
    setDeleting(id);
    const r = await fetch(`/api/doctor/costs?id=${id}`, { method: "DELETE" });
    setDeleting(null);
    if (!r.ok) { show({ status: "error", title: t("Couldn't delete. Try again.", "মোছা যায়নি। আবার চেষ্টা করুন।") }); return; }
    onDeleted(id);
  }

  return (
    <section className="rounded-card border border-border-tertiary bg-background-primary p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-label-2 font-semibold text-text-primary">{t("What you kept", "হাতে থাকল")}</h2>
          <p className="text-body-3 text-text-secondary">{t("Fees taken, less the chamber's costs you add here.", "নেওয়া ফি থেকে এখানে যোগ করা চেম্বারের খরচ বাদ।")}</p>
        </div>
        <Button size="sm" variant="secondary" leftIcon={<Plus size={16} aria-hidden />} disabled={!full} onClick={() => setAdding(true)}>{t("Add a cost", "খরচ যোগ করুন")}</Button>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div><dt className="text-label-4 text-text-secondary">{t("Fees taken", "নেওয়া ফি")}</dt><dd className="mt-1 text-h5 font-semibold tabular-nums text-text-primary">{moneyText(lang, revenue, symbol)}</dd></div>
        <div><dt className="text-label-4 text-text-secondary">{t("Costs", "খরচ")}</dt><dd className="mt-1 text-h5 font-semibold tabular-nums text-text-primary">{moneyText(lang, spent, symbol)}</dd></div>
        <div>
          <dt className="text-label-4 text-text-secondary">{t("Kept", "থাকল")}</dt>
          <dd className={cx("mt-1 text-h5 font-semibold tabular-nums", kept < 0 ? "text-status-error-dark" : "text-text-primary")}>{moneyText(lang, kept, symbol)}</dd>
          <dd className="mt-0.5"><Delta now={kept} before={keptBefore} format={(n) => moneyText(lang, n, symbol)} /></dd>
        </div>
      </dl>
      {!full ? (
        <p className="mt-4 text-body-3 text-text-tertiary">{t("Adding costs opens after the database update.", "ডাটাবেস আপডেটের পর খরচ যোগ করা যাবে।")}</p>
      ) : costs.length > 0 ? (
        <ul className="mt-4 divide-y divide-border-tertiary border-t border-border-tertiary">
          {costs.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-body-2 text-text-primary">{kindName(c.category)}{c.note ? <span className="text-text-secondary"> · {c.note}</span> : null}</p>
                <p className="text-body-3 text-text-tertiary">{dateText(lang, c.date)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-label-3 font-medium tabular-nums text-text-primary">{moneyText(lang, c.amount, symbol)}</span>
                <Button size="xs" variant="ghost" iconOnly label={t("Delete cost", "খরচ মুছুন")} leftIcon={<Trash2 size={14} />} loading={deleting === c.id} onClick={() => remove(c.id)} />
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title={t("Add a cost", "খরচ যোগ করুন")}
        description={t("Only you see this. It's taken off your fees in Reports.", "শুধু আপনি দেখেন। রিপোর্টে ফি থেকে বাদ যায়।")}
        footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>{t("Back", "ফিরে যান")}</Button>
          <Button loading={saving} disabled={!form.amount || Number(form.amount) <= 0} onClick={save}>{t("Save cost", "খরচ রাখুন")}</Button>
        </>}
      >
        <div className="grid gap-4 pb-2 sm:grid-cols-2">
          <Select label={t("For", "কীসের")} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} options={kinds} />
          <TextInput label={t(`Amount (${symbol})`, `টাকা (${symbol})`)} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} />
          <TextInput label={t("Date", "তারিখ")} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <TextInput label={t("Note", "নোট")} optional value={form.note} maxLength={120} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t("December rent", "ডিসেম্বরের ভাড়া")} />
        </div>
      </Modal>
    </section>
  );
}
