"use client";
// BookMyDoc staff: setup calls doctors asked for, and what people reported
// about doctors' pages.
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Banner, Button, Card, useToast } from "@/components/ds";

type Doc = { name: string; slug: string; phone: string | null } | null;
type Call = { id: string; phone: string; slot_label: string; status: "requested" | "done" | "cancelled"; notes: string | null; created_at: string; doctors: Doc };
type Report = { id: string; reason: string; details: string | null; contact: string | null; status: "open" | "closed"; created_at: string; doctors: Doc };

const REASON: Record<string, string> = { details: "Details are wrong", contact: "Can't reach the chamber", "not-doctor": "Not a real doctor", other: "Something else" };
const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function RequestsDesk() {
  const { show } = useToast();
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
    if (!r.ok) show({ status: "error", title: j.error || "Couldn't save. Try again." });
    load();
  }

  if (failed) return <Alert status="error" title="Couldn't load requests" description="Check your connection and refresh the page." />;
  if (!data) return <div className="h-40 animate-pulse rounded-16 bg-background-tertiary" />;

  const calls = data.calls.filter((c) => c.status === "requested");
  const pastCalls = data.calls.filter((c) => c.status !== "requested").slice(0, 20);
  const reports = data.reports.filter((r) => r.status === "open");

  return (
    <div className="space-y-6">
      {!data.full && <Banner status="warning" title="Run the database update first" description="Paste supabase/RUN_THIS_ONCE.sql into the Supabase SQL editor." />}

      <Card title="Setup calls to make" description="Call the doctor in the time they chose and set up hours, fees and their page together.">
        <div className="mt-4">
          {calls.length === 0 ? <p className="text-body-2 text-text-secondary">No calls waiting.</p> : (
            <ul className="divide-y divide-border-tertiary">
              {calls.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-label-2 font-semibold text-text-primary">{c.slot_label}</p>
                    <p className="text-body-3 text-text-secondary">
                      {c.doctors?.name ?? "Doctor"} · <a className="text-text-brand hover:underline" href={`tel:${c.phone}`}>{c.phone}</a> · asked {when(c.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={busy === c.id} onClick={() => set("call", c.id, "cancelled")}>Couldn&apos;t reach</Button>
                    <Button size="sm" loading={busy === c.id} onClick={() => set("call", c.id, "done")}>Done</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card title="Reports about doctor pages" description="Sent from the “Report this page” link. The doctor doesn't see these.">
        <div className="mt-4">
          {reports.length === 0 ? <p className="text-body-2 text-text-secondary">No open reports.</p> : (
            <ul className="divide-y divide-border-tertiary">
              {reports.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-label-2 font-semibold text-text-primary">{REASON[r.reason] ?? r.reason}</p>
                    <p className="text-body-3 text-text-secondary">
                      <a className="text-text-brand hover:underline" href={`/${r.doctors?.slug ?? ""}`} target="_blank" rel="noreferrer">{r.doctors?.name ?? "Doctor"}</a> · {when(r.created_at)}
                    </p>
                    {r.details && <p className="mt-1 max-w-prose whitespace-pre-line text-body-2 text-text-primary">{r.details}</p>}
                  </div>
                  <Button size="sm" variant="secondary" loading={busy === r.id} onClick={() => set("report", r.id, "closed")}>Close</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {pastCalls.length > 0 && (
        <Card title="Earlier calls">
          <ul className="mt-3 divide-y divide-border-tertiary">
            {pastCalls.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-body-2 text-text-secondary">
                <span>{c.doctors?.name ?? "Doctor"} · {c.slot_label}</span>
                {c.status === "done" ? <Badge color="green" size="sm">Done</Badge> : <Badge color="gray" size="sm">Not reached</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
