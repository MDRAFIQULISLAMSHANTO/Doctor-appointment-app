"use client";
// Help: call or WhatsApp BookMyDoc, ask for a setup call at a time that suits,
// and short answers to what doctors ask most.
import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { Badge, Banner, Button, Card, SegmentedControl, Select, TextInput, useToast } from "@/components/ds";

type Call = { id: string; phone: string; slot_label: string; slot_start: string | null; status: "requested" | "done" | "cancelled"; created_at: string };
type Data = { full: boolean; support: { phone: string; email: string }; calls: Call[]; phone: string };

const WINDOWS = [
  { value: "morning", label: "10 AM – 1 PM" },
  { value: "afternoon", label: "3 PM – 6 PM" },
  { value: "evening", label: "7 PM – 9 PM" },
];

const QUESTIONS: { q: string; a: string }[] = [
  { q: "How do patients book me?", a: "Share your page link, or print the QR poster from Today. Patients pick a day and time, and the booking shows in Bookings straight away." },
  { q: "What happens when I take days off?", a: "Add them in Settings → Days off. Bookings on those days are cancelled, and each patient sees your reason on their booking page with a button to choose a new day." },
  { q: "What counts toward my plan's limit?", a: "Every appointment in the month: online, phone and walk-in. At the limit only new online bookings stop for the rest of the month. You and your assistant can still add patients." },
  { q: "How do I pay for a plan?", a: "Open Plan, choose a plan, Send Money by bKash or Nagad to the number shown, then type the transaction ID. Your plan starts as soon as we find the payment." },
  { q: "What can my assistant see?", a: "The day's list, check-in, payments and walk-ins. Not prescriptions, notes or patient history." },
  { q: "Can I change my page?", a: "Yes. My page has your photo, chambers, phone numbers, fees, colours and your own sections. Changes show on your page as soon as you save." },
];

const waLink = (phone: string) => `https://wa.me/88${phone.replace(/\D/g, "").replace(/^88/, "")}`;

function nextDays(n: number) {
  const out: { value: string; label: string }[] = [];
  const fmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" });
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.now() + i * 86_400_000);
    out.push({ value: iso.format(d), label: i === 0 ? `Today, ${fmt.format(d)}` : i === 1 ? `Tomorrow, ${fmt.format(d)}` : fmt.format(d) });
  }
  return out;
}

export function Help() {
  const { show } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [phone, setPhone] = useState("");
  const days = useMemo(() => nextDays(8), []);
  const [date, setDate] = useState(days[1].value);
  const [win, setWin] = useState("morning");
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    fetch("/api/doctor/help").then((r) => (r.ok ? r.json() : null)).then((j: Data | null) => {
      if (!j) return;
      setData(j);
      setPhone((p) => p || j.phone);
    }).catch(() => {});
  }, []);
  useEffect(load, [load]);

  async function ask() {
    setSending(true);
    const r = await fetch("/api/doctor/help", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, date, window: win }) });
    const j = await r.json().catch(() => ({}));
    setSending(false);
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't send. Try again." }); return; }
    show({ status: "success", title: "Call requested", description: "We'll ring you at the time you chose." });
    load();
  }

  async function cancel(id: string) {
    const r = await fetch(`/api/doctor/help?id=${id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) show({ status: "error", title: j.error || "Couldn't cancel. Try again." });
    load();
  }

  const support = data?.support.phone ?? "";
  const open = data?.calls.filter((c) => c.status === "requested") ?? [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">Help</h1>
        <p className="mt-1 text-body-2 text-text-secondary">Talk to a person at BookMyDoc, or ask us to call you and set things up together.</p>
      </div>

      <Card title="Talk to us">
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {support ? (
            <>
              <a href={`tel:${support}`} className="btn btn-md btn-primary"><Phone size={18} aria-hidden /> Call {support}</a>
              <a href={waLink(support)} target="_blank" rel="noreferrer" className="btn btn-md btn-secondary"><MessageCircle size={18} aria-hidden /> WhatsApp</a>
            </>
          ) : (
            <div className="h-12 w-64 animate-pulse rounded-12 bg-background-tertiary" />
          )}
          {data?.support.email && <a href={`mailto:${data.support.email}`} className="text-label-3 text-text-brand hover:underline">{data.support.email}</a>}
        </div>
      </Card>

      <Card title="Ask for a setup call" description="Someone from BookMyDoc calls you, and you set up your hours, fees and page together. It takes about 20 minutes.">
        <div className="mt-4 flex flex-col gap-4">
          {data && !data.full && <Banner status="information" title="Setup calls open after the database update" description="Call or WhatsApp us meanwhile." />}
          {open.length > 0 && (
            <ul className="flex flex-col gap-2">
              {open.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-12 bg-background-secondary px-4 py-3">
                  <div>
                    <p className="text-label-2 font-medium text-text-primary">{c.slot_label}</p>
                    <p className="text-body-3 text-text-secondary">We&apos;ll call {c.phone}</p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => cancel(c.id)}>Cancel</Button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Phone to call" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
            <Select label="Day" value={date} onChange={(e) => setDate(e.target.value)} options={days} />
          </div>
          <SegmentedControl label="Time" value={win} onChange={setWin} segments={WINDOWS} fullWidth />
          <div>
            <Button loading={sending} disabled={!data?.full || open.length >= 2} onClick={ask}>Ask for a call</Button>
          </div>
        </div>
      </Card>

      <Card title="Common questions">
        <div className="mt-2 divide-y divide-border-tertiary">
          {QUESTIONS.map((x) => (
            <details key={x.q} className="group py-3">
              <summary className="cursor-pointer list-none text-label-2 font-medium text-text-primary marker:hidden">
                <span className="flex items-center justify-between gap-3">{x.q}<span aria-hidden className="text-text-tertiary transition-transform group-open:rotate-45">+</span></span>
              </summary>
              <p className="mt-2 text-body-2 text-text-secondary">{x.a}</p>
            </details>
          ))}
        </div>
      </Card>

      {data && data.calls.some((c) => c.status !== "requested") && (
        <Card title="Earlier calls">
          <ul className="mt-3 flex flex-col gap-2">
            {data.calls.filter((c) => c.status !== "requested").map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 text-body-2 text-text-secondary">
                {c.slot_label}
                {c.status === "done" ? <Badge color="green" size="sm">Done</Badge> : <Badge color="gray" size="sm">Cancelled</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
