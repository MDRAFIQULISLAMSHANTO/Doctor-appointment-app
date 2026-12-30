"use client";
// Doctor settings on one page: profile (printed on prescriptions), opening
// hours and days off (drive the public booking page), booking link, the AI
// assistant, password, and installing the app.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Trash2 } from "lucide-react";
import { Button, Card, Modal, SegmentedControl, Select, TextArea, TextInput, Toggle, useToast } from "@/components/ds";
import { InstallAppCard } from "@/components/pwa/InstallAppCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { useLang } from "@/components/i18n/LangProvider";
import { CURRENCIES } from "@/lib/currency";
import { cx } from "@/lib/cx";
import { fullDate, isoDate } from "@/lib/doctor/format";
import { useDoctor } from "../DoctorContext";
import { AiSettings } from "./AiSettings";

type Day = { day_of_week: string; is_open: boolean; start_time: string; end_time: string; slot_minutes: number; max_patients: number; second_start?: string | null; second_end?: string | null };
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
  ["language", "Language"],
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
          <Language />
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

function Language() {
  const { doctor } = useDoctor();
  const router = useRouter();
  const { t, lang, setLang } = useLang();
  const { show } = useToast();
  const [sms, setSms] = useState<string>(doctor.sms_language ?? "en");

  async function saveSms(v: string) {
    const before = sms;
    setSms(v);
    const r = await fetch("/api/doctor/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sms_language: v }) }).catch(() => null);
    if (!r?.ok) {
      setSms(before);
      return show({ status: "error", title: t("Not saved. Try again.", "রাখা হয়নি। আবার চেষ্টা করুন।") });
    }
    show({ status: "success", title: t("Saved", "রাখা হয়েছে") });
    router.refresh();
  }

  const segments = [{ value: "en", label: "English" }, { value: "bn", label: "বাংলা" }];
  return (
    <div id="language" className="scroll-mt-20">
      <Card title={t("Language", "ভাষা")}>
        <div className="mt-4 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-label-3 font-medium text-text-primary">{t("Screens on this device", "এই ডিভাইসের স্ক্রিন")}</p>
            <SegmentedControl label={t("Screens on this device", "এই ডিভাইসের স্ক্রিন")} value={lang} onChange={(v) => setLang(v === "bn" ? "bn" : "en")} segments={segments} />
          </div>
          {doctor.full && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-label-3 font-medium text-text-primary">{t("Text messages to patients", "রোগীদের মেসেজ")}</p>
                <p className="text-body-3 text-text-secondary">{t("For bookings and changes your chamber makes.", "চেম্বার থেকে করা বুকিং ও বদলের জন্য।")}</p>
              </div>
              <SegmentedControl label={t("Text messages to patients", "রোগীদের মেসেজ")} value={sms} onChange={saveSms} segments={segments} />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function Hours() {
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [days, setDays] = useState<Day[] | null>(null);
  const [full, setFull] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/schedule")
      .then((r) => r.json())
      .then((j: { schedule: Day[]; full?: boolean }) => {
        if (!live) return;
        const saved = new Map((j.schedule ?? []).map((d) => [d.day_of_week, d]));
        setDays(DAYS.map((d) => ({ ...DEFAULT_DAY(d), ...(saved.get(d) ?? {}) })));
        setFull(j.full === true);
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
    const res = await fetch("/api/schedule", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schedule: days }) });
    setSaving(false);
    if (!res.ok) return show({ status: "error", title: "Hours not saved", description: (await res.json().catch(() => ({}))).error });
    show({ status: "success", title: "Opening hours saved", description: "Your booking page shows the new times." });
  }

  const timeOptions = TIMES.map((t) => ({ value: t, label: t }));
  const pickTime = (v: string | null | undefined, fallback: string) => (v && TIMES.includes(v) ? v : fallback);

  return (
    <div id="hours" className="scroll-mt-20">
      <Card
        title="Opening hours"
        description={full ? "Patients can book a time inside these hours. Add a second session for days you see patients twice, like a morning and an evening." : "Patients can book a time inside these hours."}
        footer={<div className="flex justify-end"><Button onClick={save} loading={saving} disabled={!days}>{saving ? "Saving…" : "Save hours"}</Button></div>}
      >
        <ul className="mt-4 flex flex-col divide-y divide-border-tertiary">
          {(days ?? DAYS.map(DEFAULT_DAY)).map((d, i) => {
            const name = DAY_NAME[d.day_of_week];
            const second = d.second_start != null || d.second_end != null;
            return (
              <li key={d.day_of_week} className={cx("flex flex-wrap items-start gap-x-4 gap-y-2 py-3", !days && "opacity-50")}>
                <div className="w-36 pt-1.5">
                  <Toggle size="sm" checked={d.is_open} onChange={(v) => update(i, { is_open: v })} label={name} disabled={!days} className="py-0" />
                </div>
                {d.is_open ? (
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-[136px]"><Select size="sm" value={pickTime(d.start_time, "9:00 AM")} onChange={(e) => update(i, { start_time: e.target.value })} options={timeOptions} aria-label={`${name} opens`} /></div>
                      <span className="text-body-3 text-text-secondary">to</span>
                      <div className="w-[136px]"><Select size="sm" value={pickTime(d.end_time, "5:00 PM")} onChange={(e) => update(i, { end_time: e.target.value })} options={timeOptions} aria-label={`${name} closes`} /></div>
                      <div className="w-[160px]"><Select size="sm" value={String(d.slot_minutes)} onChange={(e) => update(i, { slot_minutes: Number(e.target.value) })} options={[10, 15, 20, 30, 45, 60].map((m) => ({ value: String(m), label: `${m} min each` }))} aria-label={`${name} time per patient`} /></div>
                    </div>
                    {full && second && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-[52px] text-body-3 text-text-secondary">Then</span>
                        <div className="w-[136px]"><Select size="sm" value={pickTime(d.second_start, "5:00 PM")} onChange={(e) => update(i, { second_start: e.target.value })} options={timeOptions} aria-label={`${name} second session starts`} /></div>
                        <span className="text-body-3 text-text-secondary">to</span>
                        <div className="w-[136px]"><Select size="sm" value={pickTime(d.second_end, "9:00 PM")} onChange={(e) => update(i, { second_end: e.target.value })} options={timeOptions} aria-label={`${name} second session ends`} /></div>
                        <Button size="xs" variant="ghost" onClick={() => update(i, { second_start: null, second_end: null })}>Remove</Button>
                      </div>
                    )}
                    {full && !second && (
                      <button type="button" onClick={() => update(i, { second_start: "5:00 PM", second_end: "9:00 PM" })} className="self-start text-label-3 font-medium text-text-brand hover:underline">
                        Add a second session
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="pt-1.5 text-body-2 text-text-tertiary">Closed</span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

type Off = { id: string; date: string; reason: string | null; session?: number | null; group_id?: string | null };
type OffGroup = { key: string; id: string; group: string | null; from: string; to: string; reason: string | null; session: number | null };

/** Days closed together (one break of several days) are shown as one line. */
function groupOff(list: Off[]): OffGroup[] {
  const out: OffGroup[] = [];
  for (const b of [...list].sort((x, y) => x.date.localeCompare(y.date))) {
    const last = out[out.length - 1];
    if (b.group_id && last?.group === b.group_id) {
      last.to = b.date;
      continue;
    }
    out.push({ key: b.id ?? b.date, id: b.id, group: b.group_id ?? null, from: b.date, to: b.date, reason: b.reason, session: b.session ?? null });
  }
  return out;
}

const SESSION_LABEL: Record<string, string> = { "": "Whole day", "1": "First session only", "2": "Second session only" };

function DaysOff() {
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [list, setList] = useState<Off[] | null>(null);
  const [full, setFull] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [session, setSession] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const today = isoDate();

  useEffect(() => {
    let live = true;
    fetch("/api/schedule")
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        setList((j.blocked_dates ?? []).filter((b: Off) => b.date >= today));
        setFull(j.full === true);
      })
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [doctor.id, tick, today]);

  /** expect: how many bookings the doctor agreed to cancel (from the check). */
  const payload = (dryRun: boolean, expect: number) => ({ from, to: to || from, session: session ? Number(session) : null, reason: reason.trim(), dryRun, expect });

  async function close(dryRun: boolean, expect = 0) {
    if (!from) return;
    setBusy(true);
    const res = await fetch("/api/schedule/blocked", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload(dryRun, expect)) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 409) return setConfirm(j.affected);
    if (!res.ok) return show({ status: "error", title: "Couldn't close those days", description: j.error });
    if (dryRun) {
      if (j.affected > 0) return setConfirm(j.affected);
      return close(false, 0);
    }
    setConfirm(null);
    const range = to && to !== from ? `${fullDate(from)} to ${fullDate(to)}` : fullDate(from);
    show({
      status: "success",
      title: `${range} closed for booking`,
      description: j.cancelled ? `${j.cancelled} booking${j.cancelled === 1 ? " was" : "s were"} cancelled. Patients are asked to choose a new day.` : undefined,
    });
    setFrom("");
    setTo("");
    setSession("");
    setReason("");
    setTick((t) => t + 1);
  }

  async function open(g: OffGroup) {
    const q = g.group ? `group=${g.group}` : g.id ? `id=${g.id}` : `date=${g.from}`;
    const res = await fetch(`/api/schedule/blocked?${q}`, { method: "DELETE" });
    if (!res.ok) return show({ status: "error", title: "Couldn't open it again" });
    setTick((t) => t + 1);
  }

  const groups = groupOff(list ?? []);
  const inputCls = "h-10 rounded-control border border-border-secondary bg-background-primary px-3 text-body-2 outline-none focus:border-border-brand focus:shadow-focus-brand";

  return (
    <div id="off" className="scroll-mt-20">
      <Card title="Days off" description="Holidays, conferences or a day you're unwell. Patients can't book then, and anyone already booked is asked to choose a new day.">
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-label-3 font-medium text-text-primary">
            From
            <input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); if (to && to < e.target.value) setTo(""); }} className={inputCls} />
          </label>
          <label className="flex flex-col gap-1.5 text-label-3 font-medium text-text-primary">
            <span>Until <span className="font-normal text-text-tertiary">(optional)</span></span>
            <input type="date" value={to} min={from || today} onChange={(e) => setTo(e.target.value)} className={inputCls} />
          </label>
          {full && (
            <div className="sm:col-span-2">
              <SegmentedControl
                label="Close"
                value={session}
                onChange={setSession}
                segments={[{ value: "", label: "Whole day" }, { value: "1", label: "First session" }, { value: "2", label: "Second session" }]}
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <TextInput label="Why" optional={!full} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} placeholder="Conference, Eid holiday, unwell…" hint="Patients whose booking is cancelled see this on their booking page." />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button size="sm" onClick={() => close(true)} loading={busy} disabled={!from || (full && !reason.trim())}>Close for booking</Button>
        </div>

        <ul className="mt-4 flex flex-col">
          {list?.length === 0 && <li className="py-2 text-body-2 text-text-tertiary">No days off coming up.</li>}
          {groups.map((g) => (
            <li key={g.key} className="flex items-center justify-between gap-3 border-t border-border-tertiary py-2.5">
              <span className="min-w-0 text-body-2 text-text-primary">
                {g.from === g.to ? fullDate(g.from) : `${fullDate(g.from)} to ${fullDate(g.to)}`}
                {g.session ? <span className="text-text-secondary"> · {SESSION_LABEL[String(g.session)].toLowerCase()}</span> : null}
                {g.reason && <span className="text-text-secondary"> · {g.reason}</span>}
              </span>
              <Button size="xs" variant="ghost" iconOnly label={`Open ${fullDate(g.from)} again`} leftIcon={<Trash2 size={16} />} onClick={() => open(g)} />
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        type="destructive"
        title={`Cancel ${confirm} booking${confirm === 1 ? "" : "s"}?`}
        description={`${confirm === 1 ? "One patient is" : `${confirm} patients are`} booked in that time. Their bookings will be cancelled and they'll be asked to choose a new day.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>Keep the days open</Button>
            <Button variant="destructive" onClick={() => close(false, confirm ?? 0)} loading={busy}>Close and cancel</Button>
          </>
        }
      />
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
