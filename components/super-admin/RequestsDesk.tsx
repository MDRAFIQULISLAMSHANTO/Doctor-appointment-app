"use client";
// BookMyDoc staff: setup calls doctors asked for, and what people reported
// about doctors' pages.
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Banner, Button, Card, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import type { Lang } from "@/lib/i18n";

type Doc = { name: string; slug: string; phone: string | null } | null;
type Call = { id: string; phone: string; slot_label: string; status: "requested" | "done" | "cancelled"; notes: string | null; created_at: string; doctors: Doc };
type Report = { id: string; reason: string; details: string | null; contact: string | null; status: "open" | "closed"; created_at: string; doctors: Doc };

const REASON: Record<string, [string, string]> = { details: ["Details are wrong", "তথ্য ভুল"], contact: ["Can't reach the chamber", "চেম্বারে যোগাযোগ করা যায় না"], "not-doctor": ["Not a real doctor", "আসল চিকিৎসক নন"], other: ["Something else", "অন্য কিছু"] };
const when = (lang: Lang, iso: string) => new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function RequestsDesk() {
  const { show } = useToast();
  const { t, lang } = useLang();
  const [data, setData] = useState<{ full: boolean; calls: Call[]; reports: Report[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/super-admin/requests").then((r) => (r.ok ? r.json() : Promise.reject())).then(setData).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  async function set(kind: "call" | "report", id: string, status: string) {
    setBusy(id);
    const r = await fetch("/api/super-admin/requests", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id, status }) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) show({ status: "error", title: (lang === "en" && j.error) || t("Couldn't save. Try again.", "রাখা যায়নি। আবার চেষ্টা করুন।") });
    load();
  }

  if (failed) return <Alert status="error" title={t("Couldn't load requests", "অনুরোধ আনা যায়নি")} description={t("Check your connection and refresh the page.", "ইন্টারনেট দেখে পেজটি আবার খুলুন।")} />;
  if (!data) return <div className="h-40 animate-pulse rounded-16 bg-background-tertiary" />;

  const calls = data.calls.filter((c) => c.status === "requested");
  const pastCalls = data.calls.filter((c) => c.status !== "requested").slice(0, 20);
  const reports = data.reports.filter((r) => r.status === "open");

  return (
    <div className="space-y-6">
      {!data.full && <Banner status="warning" title={t("Run the database update first", "আগে ডেটাবেস আপডেট চালান")} description={t("Paste supabase/RUN_THIS_ONCE.sql into the Supabase SQL editor.", "supabase/RUN_THIS_ONCE.sql ফাইলটি Supabase SQL editor-এ চালান।")} />}

      <Card title={t("Setup calls to make", "যাঁদের ফোন করতে হবে")} description={t("Call the doctor in the time they chose and set up hours, fees and their page together.", "চিকিৎসকের বেছে নেওয়া সময়ে ফোন করে সময়, ফি ও পেজ একসাথে ঠিক করুন।")}>
        <div className="mt-4">
          {calls.length === 0 ? <p className="text-body-2 text-text-secondary">{t("No calls waiting.", "ফোন করার কেউ নেই।")}</p> : (
            <ul className="divide-y divide-border-tertiary">
              {calls.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-label-2 font-semibold text-text-primary">{c.slot_label}</p>
                    <p className="text-body-3 text-text-secondary">
                      {c.doctors?.name ?? t("Doctor", "চিকিৎসক")} · <a className="text-text-brand hover:underline" href={`tel:${c.phone}`}>{c.phone}</a> · {t("asked", "চেয়েছেন")} {when(lang, c.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={busy === c.id} onClick={() => set("call", c.id, "cancelled")}>{t("Couldn't reach", "পাওয়া যায়নি")}</Button>
                    <Button size="sm" loading={busy === c.id} onClick={() => set("call", c.id, "done")}>{t("Done", "হয়েছে")}</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card title={t("Reports about doctor pages", "চিকিৎসকের পেজ নিয়ে অভিযোগ")} description={t("Sent from the “Report this page” link. The doctor doesn't see these.", "পেজের “রিপোর্ট করুন” লিংক থেকে আসে। চিকিৎসক এগুলো দেখেন না।")}>
        <div className="mt-4">
          {reports.length === 0 ? <p className="text-body-2 text-text-secondary">{t("No open reports.", "কোনো খোলা অভিযোগ নেই।")}</p> : (
            <ul className="divide-y divide-border-tertiary">
              {reports.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-label-2 font-semibold text-text-primary">{REASON[r.reason] ? t(...REASON[r.reason]) : r.reason}</p>
                    <p className="text-body-3 text-text-secondary">
                      <a className="text-text-brand hover:underline" href={`/${r.doctors?.slug ?? ""}`} target="_blank" rel="noreferrer">{r.doctors?.name ?? t("Doctor", "চিকিৎসক")}</a> · {when(lang, r.created_at)}
                    </p>
                    {r.details && <p className="mt-1 max-w-prose whitespace-pre-line text-body-2 text-text-primary">{r.details}</p>}
                  </div>
                  <Button size="sm" variant="secondary" loading={busy === r.id} onClick={() => set("report", r.id, "closed")}>{t("Close", "বন্ধ করুন")}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {pastCalls.length > 0 && (
        <Card title={t("Earlier calls", "আগের ফোন")}>
          <ul className="mt-3 divide-y divide-border-tertiary">
            {pastCalls.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-body-2 text-text-secondary">
                <span>{c.doctors?.name ?? t("Doctor", "চিকিৎসক")} · {c.slot_label}</span>
                {c.status === "done" ? <Badge color="green" size="sm">{t("Done", "হয়েছে")}</Badge> : <Badge color="gray" size="sm">{t("Not reached", "পাওয়া যায়নি")}</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
