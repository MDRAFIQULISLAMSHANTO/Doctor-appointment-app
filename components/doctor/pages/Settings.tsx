"use client";
// Doctor settings on one page: profile (printed on prescriptions), opening
// hours and days off (drive the public booking page), booking link, the AI
// assistant, password, and installing the app.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Trash2 } from "lucide-react";
import { Button, Card, Select, TextArea, TextInput, Toggle, useToast } from "@/components/ds";
import { InstallAppCard } from "@/components/pwa/InstallAppCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { CURRENCIES } from "@/lib/currency";
import { cx } from "@/lib/cx";
import { fullDate, isoDate } from "@/lib/doctor/format";
import { useDoctor } from "../DoctorContext";
import { AiSettings } from "./AiSettings";

type Day = { day_of_week: string; is_open: boolean; start_time: string; end_time: string; slot_minutes: number; max_patients: number };
const DAYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
const DAY_NAME: Record<string, string> = { Sat: "Saturday", Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday" };
const DEFAULT_DAY = (d: string): Day => ({ day_of_week: d, is_open: d !== "Fri", start_time: "9:00 AM", end_time: d === "Sat" ? "2:00 PM" : "5:00 PM", slot_minutes: 30, max_patients: 20 });
const TIMES = Array.from({ length: 36 }, (_, i) => {
  const mins = 6 * 60 + i * 30; // 6:00 AM … 11:30 PM
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
});

const SECTIONS = [
  ["profile", "Profile"],
  ["hours", "Opening hours"],
  ["off", "Days off"],
  ["link", "Booking link"],
  ["ai", "AI assistant"],
  ["security", "Password"],
  ["app", "App"],
] as const;

export function Settings() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 md:px-8 md:py-8">
      <h1 className="text-h3 font-semibold text-text-primary">Settings</h1>
      <p className="mt-1 text-body-2 text-text-secondary">Your details print on every prescription and show on your booking page.</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-20 flex flex-col gap-0.5">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-10 px-3 py-2 text-label-3 text-text-secondary hover:bg-background-hover hover:text-text-primary">{label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <Profile />
          <Hours />
          <DaysOff />
          <BookingLink />
          <AiSettings />
          <Password />
          <div id="app" className="scroll-mt-20"><InstallAppCard /></div>
        </div>
      </div>
    </div>
  );
}

function Profile() {
  const { doctor } = useDoctor();
  const router = useRouter();
  const { show } = useToast();
  const [f, setF] = useState({
    name: doctor.name,
    specialty: doctor.specialty,
    phone: doctor.phone ?? "",
    hospital: doctor.hospital ?? "",
    address: doctor.address ?? "",
    city: doctor.city ?? "",
    bio: doctor.bio ?? "",
    currency: doctor.currency ?? "BDT",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function save() {
    setSaving(true);
    const res = await fetch("/api/doctor/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return show({ status: "error", title: "Not saved", description: j.error });
    show({ status: "success", title: "Profile saved" });
    router.refresh();
  }

  return (
    <div id="profile" className="scroll-mt-20">
      <Card title="Profile" description="Printed at the top of your prescriptions." footer={<div className="flex justify-end"><Button onClick={save} loading={saving}>{saving ? "Saving…" : "Save profile"}</Button></div>}>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <TextInput label="Name" value={f.name} onChange={set("name")} required />
          <TextInput label="Degrees and specialty" value={f.specialty} onChange={set("specialty")} required placeholder="MBBS, FCPS (Physical Medicine)" />
          <TextInput label="Chamber / hospital" value={f.hospital} onChange={set("hospital")} />
          <TextInput label="Phone for patients" value={f.phone} onChange={set("phone")} inputMode="tel" />
          <TextInput label="Address" value={f.address} onChange={set("address")} containerClassName="md:col-span-2" />
          <TextInput label="City" value={f.city} onChange={set("city")} />
          <Select label="Currency" value={f.currency} onChange={set("currency")} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.symbol}  ${c.label}` }))} />
          <div className="md:col-span-2">
            <TextArea label="About you" value={f.bio} onChange={set("bio")} rows={3} maxLength={2000} showCount hint="Shown on your booking page." />
          </div>
        </div>
      </Card>
    </div>
  );
}

function Hours() {
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [days, setDays] = useState<Day[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/schedule?doctor_id=${doctor.id}`)
      .then((r) => r.json())
      .then((j: { schedule: Day[] }) => {
        if (!live) return;
        const saved = new Map((j.schedule ?? []).map((d) => [d.day_of_week, d]));
        setDays(DAYS.map((d) => ({ ...DEFAULT_DAY(d), ...(saved.get(d) ?? {}) })));
      })
      .catch(() => live && setDays(DAYS.map(DEFAULT_DAY)));
    return () => {
      live = false;
    };
  }, [doctor.id]);

  const update = (i: number, patch: Partial<Day>) => setDays((list) => list && list.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  async function save() {
    if (!days) return;
    setSaving(true);
    const schedule = days.map((d) => (d.is_open ? d : { ...d, start_time: d.start_time === "—" ? "9:00 AM" : d.start_time, end_time: d.end_time === "—" ? "5:00 PM" : d.end_time }));
    const res = await fetch("/api/schedule", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schedule }) });
    setSaving(false);
    if (!res.ok) return show({ status: "error", title: "Hours not saved", description: (await res.json().catch(() => ({}))).error });
    show({ status: "success", title: "Opening hours saved", description: "Your booking page shows the new times." });
  }

  const timeOptions = TIMES.map((t) => ({ value: t, label: t }));

  return (
    <div id="hours" className="scroll-mt-20">
      <Card title="Opening hours" description="Patients can book a slot inside these hours." footer={<div className="flex justify-end"><Button onClick={save} loading={saving} disabled={!days}>{saving ? "Saving…" : "Save hours"}</Button></div>}>
        <ul className="mt-4 flex flex-col divide-y divide-border-tertiary">
          {(days ?? DAYS.map(DEFAULT_DAY)).map((d, i) => (
            <li key={d.day_of_week} className={cx("flex flex-wrap items-center gap-x-4 gap-y-2 py-3", !days && "opacity-50")}>
              <div className="w-36">
                <Toggle size="sm" checked={d.is_open} onChange={(v) => update(i, { is_open: v })} label={DAY_NAME[d.day_of_week]} disabled={!days} className="py-0" />
              </div>
              {d.is_open ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="w-[156px]"><Select size="sm" value={TIMES.includes(d.start_time) ? d.start_time : "9:00 AM"} onChange={(e) => update(i, { start_time: e.target.value })} options={timeOptions} aria-label={`${DAY_NAME[d.day_of_week]} opens`} /></div>
                  <span className="text-body-3 text-text-secondary">to</span>
                  <div className="w-[156px]"><Select size="sm" value={TIMES.includes(d.end_time) ? d.end_time : "5:00 PM"} onChange={(e) => update(i, { end_time: e.target.value })} options={timeOptions} aria-label={`${DAY_NAME[d.day_of_week]} closes`} /></div>
                  <div className="w-[180px]"><Select size="sm" value={String(d.slot_minutes)} onChange={(e) => update(i, { slot_minutes: Number(e.target.value) })} options={[10, 15, 20, 30, 45, 60].map((m) => ({ value: String(m), label: `${m} min slots` }))} aria-label={`${DAY_NAME[d.day_of_week]} slot length`} /></div>
                </div>
              ) : (
                <span className="text-body-2 text-text-tertiary">Closed</span>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function DaysOff() {
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [list, setList] = useState<{ date: string; reason: string | null }[] | null>(null);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    fetch(`/api/schedule?doctor_id=${doctor.id}`)
      .then((r) => r.json())
      .then((j) => live && setList((j.blocked_dates ?? []).filter((b: { date: string }) => b.date >= isoDate()).sort((a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date))))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [doctor.id, tick]);

  async function add() {
    if (!date) return;
    const res = await fetch("/api/schedule/blocked", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, reason: reason.trim() || null }) });
    if (!res.ok) return show({ status: "error", title: "Couldn't add the day off" });
    show({ status: "success", title: `${fullDate(date)} is now closed for booking` });
    setDate("");
    setReason("");
    setTick((t) => t + 1);
  }
  async function remove(d: string) {
    await fetch(`/api/schedule/blocked?date=${d}`, { method: "DELETE" });
    setTick((t) => t + 1);
  }

  return (
    <div id="off" className="scroll-mt-20">
      <Card title="Days off" description="Holidays or conferences. Patients can't book on these days.">
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <input type="date" value={date} min={isoDate()} onChange={(e) => setDate(e.target.value)} className="h-10 rounded-control border border-border-secondary px-4 text-body-2 outline-none focus:border-border-brand focus:shadow-focus-brand" aria-label="Day off" />
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" className="h-10 min-w-0 flex-1 rounded-control border border-border-secondary px-4 text-body-2 outline-none placeholder:text-text-tertiary focus:border-border-brand focus:shadow-focus-brand" aria-label="Reason" />
          <Button size="sm" onClick={add} disabled={!date}>Add day off</Button>
        </div>
        <ul className="mt-3 flex flex-col">
          {list?.length === 0 && <li className="py-2 text-body-2 text-text-tertiary">No days off coming up.</li>}
          {list?.map((b) => (
            <li key={b.date} className="flex items-center justify-between gap-3 border-t border-border-tertiary py-2 first:border-t-0">
              <span className="text-body-2 text-text-primary">{fullDate(b.date)}{b.reason && <span className="text-text-secondary"> · {b.reason}</span>}</span>
              <Button size="xs" variant="ghost" iconOnly label={`Open ${fullDate(b.date)} again`} leftIcon={<Trash2 size={16} />} onClick={() => remove(b.date)} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function BookingLink() {
  const { doctor } = useDoctor();
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(`/${doctor.slug}`);
  useEffect(() => {
    const t = setTimeout(() => setUrl(`${window.location.origin}/${doctor.slug}`), 0);
    return () => clearTimeout(t);
  }, [doctor.slug]);

  return (
    <div id="link" className="scroll-mt-20">
      <Card title="Booking link" description="Share it on Facebook, WhatsApp or your chamber's signboard. Patients book a slot themselves.">
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-control bg-background-tertiary px-4 py-2.5 text-body-2 text-text-primary">{url}</code>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            onClick={async () => {
              await navigator.clipboard?.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
          <a href={`/${doctor.slug}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-ghost">
            <ExternalLink size={16} aria-hidden /> Open
          </a>
        </div>
      </Card>
    </div>
  );
}

function Password() {
  const { show } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setError("");
    setSaving(true);
    const res = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, password: next }) });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(j.error ?? "Couldn't change the password.");
    setCurrent("");
    setNext("");
    show({ status: "success", title: "Password changed" });
  }

  return (
    <div id="security" className="scroll-mt-20">
      <Card title="Password" description="Forgot it? Use “Forgot password?” on the sign-in page; a code goes to your email." footer={<div className="flex justify-end"><Button onClick={save} loading={saving} disabled={!current || next.length < 8}>Change password</Button></div>}>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <PasswordInput label="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          <PasswordInput label="New password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" hint="At least 8 characters." />
        </div>
        {error && <p className="mt-3 text-body-2 text-status-error-dark" role="alert">{error}</p>}
      </Card>
    </div>
  );
}
