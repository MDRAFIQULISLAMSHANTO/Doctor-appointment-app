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
import { dateText, isoDate } from "@/lib/doctor/format";
import { dayName, digits, time as timeText } from "@/lib/i18n";
import { useDoctor } from "../DoctorContext";
import { AiSettings } from "./AiSettings";
import { Leave, LeftBanner } from "./Leave";

type Day = { day_of_week: string; is_open: boolean; start_time: string; end_time: string; slot_minutes: number; max_patients: number; second_start?: string | null; second_end?: string | null };
const DAYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
const DEFAULT_DAY = (d: string): Day => ({ day_of_week: d, is_open: d !== "Fri", start_time: "9:00 AM", end_time: d === "Sat" ? "2:00 PM" : "5:00 PM", slot_minutes: 30, max_patients: 20 });
const TIMES = Array.from({ length: 36 }, (_, i) => {
  const mins = 6 * 60 + i * 30; // 6:00 AM … 11:30 PM
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
});

const SECTIONS = [
  ["profile", "Profile", "প্রোফাইল"],
  ["hours", "Opening hours", "বসার সময়"],
  ["off", "Days off", "ছুটির দিন"],
  ["link", "Booking link", "বুকিং লিংক"],
  ["ai", "AI assistant", "AI সহকারী"],
  ["security", "Password", "পাসওয়ার্ড"],
  ["language", "Language", "ভাষা"],
  ["app", "App", "অ্যাপ"],
] as const;

export function Settings() {
  const { t } = useLang();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 md:px-8 md:py-8">
      <h1 className="text-h3 font-semibold text-text-primary">{t("Settings", "সেটিংস")}</h1>
      <p className="mt-1 text-body-2 text-text-secondary">{t("Your details print on every prescription and show on your booking page.", "আপনার তথ্য প্রতিটি প্রেসক্রিপশনে ছাপা হয় ও বুকিং পেজে দেখায়।")}</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label={t("Settings sections", "সেটিংসের অংশ")} className="hidden lg:block">
          <ul className="sticky top-20 flex flex-col gap-0.5">
            {SECTIONS.map(([id, label, bn]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-10 px-3 py-2 text-label-3 text-text-secondary hover:bg-background-hover hover:text-text-primary">{t(label, bn)}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <LeftBanner />
          <Profile />
          <Hours />
          <DaysOff />
          <BookingLink />
          <AiSettings />
          <Password />
          <Language />
          <div id="app" className="scroll-mt-20"><InstallAppCard /></div>
          <Leave />
        </div>
      </div>
    </div>
  );
}

function Profile() {
  const { t } = useLang();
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
    if (!res.ok) return show({ status: "error", title: t("Not saved", "রাখা হয়নি"), description: j.error });
    show({ status: "success", title: t("Profile saved", "প্রোফাইল রাখা হয়েছে") });
    router.refresh();
  }

  return (
    <div id="profile" className="scroll-mt-20">
      <Card title={t("Profile", "প্রোফাইল")} description={t("Printed at the top of your prescriptions.", "প্রেসক্রিপশনের উপরে ছাপা হয়।")} footer={<div className="flex justify-end"><Button onClick={save} loading={saving}>{saving ? t("Saving…", "রাখা হচ্ছে…") : t("Save profile", "প্রোফাইল রাখুন")}</Button></div>}>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <TextInput label={t("Name", "নাম")} value={f.name} onChange={set("name")} required />
          <TextInput label={t("Degrees and specialty", "ডিগ্রি ও বিশেষত্ব")} value={f.specialty} onChange={set("specialty")} required placeholder="MBBS, FCPS (Physical Medicine)" />
          <TextInput label={t("Chamber / hospital", "চেম্বার / হাসপাতাল")} value={f.hospital} onChange={set("hospital")} />
          <TextInput label={t("Phone for patients", "রোগীদের জন্য ফোন")} value={f.phone} onChange={set("phone")} inputMode="tel" />
          <TextInput label={t("Address", "ঠিকানা")} value={f.address} onChange={set("address")} containerClassName="md:col-span-2" />
          <TextInput label={t("City", "শহর")} value={f.city} onChange={set("city")} />
          <Select label={t("Currency", "মুদ্রা")} value={f.currency} onChange={set("currency")} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.symbol}  ${c.label}` }))} />
          <div className="md:col-span-2">
            <TextArea label={t("About you", "আপনার কথা")} value={f.bio} onChange={set("bio")} rows={3} maxLength={2000} showCount hint={t("Shown on your booking page.", "বুকিং পেজে দেখায়।")} />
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
  const { t, lang } = useLang();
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
    if (!res.ok) return show({ status: "error", title: t("Hours not saved", "সময় রাখা হয়নি"), description: (await res.json().catch(() => ({}))).error });
    show({ status: "success", title: t("Opening hours saved", "বসার সময় রাখা হয়েছে"), description: t("Your booking page shows the new times.", "বুকিং পেজে নতুন সময় দেখাচ্ছে।") });
  }

  const timeOptions = TIMES.map((v) => ({ value: v, label: timeText(lang, v) }));
  const pickTime = (v: string | null | undefined, fallback: string) => (v && TIMES.includes(v) ? v : fallback);

  return (
    <div id="hours" className="scroll-mt-20">
      <Card
        title={t("Opening hours", "বসার সময়")}
        description={full ? t("Patients can book a time inside these hours. Add a second session for days you see patients twice, like a morning and an evening.", "রোগীরা এই সময়ের মধ্যে বুক করতে পারেন। দিনে দুবার বসলে (যেমন সকাল ও সন্ধ্যা) দ্বিতীয় সেশন যোগ করুন।") : t("Patients can book a time inside these hours.", "রোগীরা এই সময়ের মধ্যে বুক করতে পারেন।")}
        footer={<div className="flex justify-end"><Button onClick={save} loading={saving} disabled={!days}>{saving ? t("Saving…", "রাখা হচ্ছে…") : t("Save hours", "সময় রাখুন")}</Button></div>}
      >
        <ul className="mt-4 flex flex-col divide-y divide-border-tertiary">
          {(days ?? DAYS.map(DEFAULT_DAY)).map((d, i) => {
            const name = dayName(lang, d.day_of_week);
            const second = d.second_start != null || d.second_end != null;
            return (
              <li key={d.day_of_week} className={cx("flex flex-wrap items-start gap-x-4 gap-y-2 py-3", !days && "opacity-50")}>
                <div className="w-full pt-1.5 sm:w-36">
                  <Toggle size="sm" checked={d.is_open} onChange={(v) => update(i, { is_open: v })} label={name} disabled={!days} className="py-0" />
                </div>
                {d.is_open ? (
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-[158px]"><Select size="sm" value={pickTime(d.start_time, "9:00 AM")} onChange={(e) => update(i, { start_time: e.target.value })} options={timeOptions} aria-label={t(`${name} opens`, `${name} শুরু`)} /></div>
                      <span className="text-body-3 text-text-secondary">{t("to", "থেকে")}</span>
                      <div className="w-[158px]"><Select size="sm" value={pickTime(d.end_time, "5:00 PM")} onChange={(e) => update(i, { end_time: e.target.value })} options={timeOptions} aria-label={t(`${name} closes`, `${name} শেষ`)} /></div>
                      <div className="w-[190px]"><Select size="sm" value={String(d.slot_minutes)} onChange={(e) => update(i, { slot_minutes: Number(e.target.value) })} options={[10, 15, 20, 30, 45, 60].map((m) => ({ value: String(m), label: t(`${m} min each`, `${digits(lang, m)} মিনিট করে`) }))} aria-label={t(`${name} time per patient`, `${name} রোগীপ্রতি সময়`)} /></div>
                    </div>
                    {full && second && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-[52px] text-body-3 text-text-secondary">{t("Then", "তারপর")}</span>
                        <div className="w-[158px]"><Select size="sm" value={pickTime(d.second_start, "5:00 PM")} onChange={(e) => update(i, { second_start: e.target.value })} options={timeOptions} aria-label={t(`${name} second session starts`, `${name} দ্বিতীয় সেশন শুরু`)} /></div>
                        <span className="text-body-3 text-text-secondary">{t("to", "থেকে")}</span>
                        <div className="w-[158px]"><Select size="sm" value={pickTime(d.second_end, "9:00 PM")} onChange={(e) => update(i, { second_end: e.target.value })} options={timeOptions} aria-label={t(`${name} second session ends`, `${name} দ্বিতীয় সেশন শেষ`)} /></div>
                        <Button size="xs" variant="ghost" onClick={() => update(i, { second_start: null, second_end: null })}>{t("Remove", "বাদ দিন")}</Button>
                      </div>
                    )}
                    {full && !second && (
                      <button type="button" onClick={() => update(i, { second_start: "5:00 PM", second_end: "9:00 PM" })} className="self-start text-label-3 font-medium text-text-brand hover:underline">
                        {t("Add a second session", "দ্বিতীয় সেশন যোগ করুন")}
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="pt-1.5 text-body-2 text-text-tertiary">{t("Closed", "বন্ধ")}</span>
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

function DaysOff() {
  const { t, lang } = useLang();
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

  const rangeText = (a: string, b: string) => (a === b ? dateText(lang, a) : t(`${dateText(lang, a)} to ${dateText(lang, b)}`, `${dateText(lang, a)} থেকে ${dateText(lang, b)}`));

  /** expect: how many bookings the doctor agreed to cancel (from the check). */
  const payload = (dryRun: boolean, expect: number) => ({ from, to: to || from, session: session ? Number(session) : null, reason: reason.trim(), dryRun, expect });

  async function close(dryRun: boolean, expect = 0) {
    if (!from) return;
    setBusy(true);
    const res = await fetch("/api/schedule/blocked", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload(dryRun, expect)) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 409) return setConfirm(j.affected);
    if (!res.ok) return show({ status: "error", title: t("Couldn't close those days", "দিনগুলো বন্ধ করা যায়নি"), description: j.error });
    if (dryRun) {
      if (j.affected > 0) return setConfirm(j.affected);
      return close(false, 0);
    }
    setConfirm(null);
    const range = rangeText(from, to || from);
    show({
      status: "success",
      title: t(`${range} closed for booking`, `${range} বুকিং বন্ধ`),
      description: j.cancelled ? t(`${j.cancelled} booking${j.cancelled === 1 ? " was" : "s were"} cancelled. Patients are asked to choose a new day.`, `${digits(lang, j.cancelled)}টি বুকিং বাতিল হয়েছে। রোগীদের নতুন দিন বেছে নিতে বলা হয়েছে।`) : undefined,
    });
    setFrom("");
    setTo("");
    setSession("");
    setReason("");
    setTick((n) => n + 1);
  }

  async function open(g: OffGroup) {
    const q = g.group ? `group=${g.group}` : g.id ? `id=${g.id}` : `date=${g.from}`;
    const res = await fetch(`/api/schedule/blocked?${q}`, { method: "DELETE" });
    if (!res.ok) return show({ status: "error", title: t("Couldn't open it again", "আবার খোলা যায়নি") });
    setTick((n) => n + 1);
  }

  const groups = groupOff(list ?? []);
  const inputCls = "h-10 rounded-control border border-border-secondary bg-background-primary px-3 text-body-2 outline-none focus:border-border-brand focus:shadow-focus-brand";

  return (
    <div id="off" className="scroll-mt-20">
      <Card title={t("Days off", "ছুটির দিন")} description={t("Holidays, conferences or a day you're unwell. Patients can't book then, and anyone already booked is asked to choose a new day.", "ছুটি, কনফারেন্স বা অসুস্থতার দিন। তখন রোগী বুক করতে পারেন না, আর আগে বুক করা রোগীদের নতুন দিন বেছে নিতে বলা হয়।")}>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-label-3 font-medium text-text-primary">
            {t("From", "শুরু")}
            <input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); if (to && to < e.target.value) setTo(""); }} className={inputCls} />
          </label>
          <label className="flex flex-col gap-1.5 text-label-3 font-medium text-text-primary">
            <span>{t("Until", "শেষ")} <span className="font-normal text-text-tertiary">{t("(optional)", "(ঐচ্ছিক)")}</span></span>
            <input type="date" value={to} min={from || today} onChange={(e) => setTo(e.target.value)} className={inputCls} />
          </label>
          {full && (
            <div className="sm:col-span-2">
              <SegmentedControl
                label={t("Close", "বন্ধ করুন")}
                value={session}
                onChange={setSession}
                segments={[{ value: "", label: t("Whole day", "সারা দিন") }, { value: "1", label: t("First session", "প্রথম সেশন") }, { value: "2", label: t("Second session", "দ্বিতীয় সেশন") }]}
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <TextInput label={t("Why", "কারণ")} optional={!full} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} placeholder={t("Conference, Eid holiday, unwell…", "কনফারেন্স, ঈদের ছুটি, অসুস্থ…")} hint={t("Patients whose booking is cancelled see this on their booking page.", "যাঁদের বুকিং বাতিল হয় তাঁরা বুকিং পেজে এটি দেখেন।")} />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button size="sm" onClick={() => close(true)} loading={busy} disabled={!from || (full && !reason.trim())}>{t("Close for booking", "বুকিং বন্ধ করুন")}</Button>
        </div>

        <ul className="mt-4 flex flex-col">
          {list?.length === 0 && <li className="py-2 text-body-2 text-text-tertiary">{t("No days off coming up.", "সামনে কোনো ছুটি নেই।")}</li>}
          {groups.map((g) => (
            <li key={g.key} className="flex items-center justify-between gap-3 border-t border-border-tertiary py-2.5">
              <span className="min-w-0 text-body-2 text-text-primary">
                {rangeText(g.from, g.to)}
                {g.session ? <span className="text-text-secondary"> · {g.session === 1 ? t("first session only", "শুধু প্রথম সেশন") : t("second session only", "শুধু দ্বিতীয় সেশন")}</span> : null}
                {g.reason && <span className="text-text-secondary"> · {g.reason}</span>}
              </span>
              <Button size="xs" variant="ghost" iconOnly label={t(`Open ${dateText(lang, g.from)} again`, `${dateText(lang, g.from)} আবার খুলুন`)} leftIcon={<Trash2 size={16} />} onClick={() => open(g)} />
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        type="destructive"
        title={t(`Cancel ${confirm} booking${confirm === 1 ? "" : "s"}?`, `${digits(lang, confirm ?? 0)}টি বুকিং বাতিল করবেন?`)}
        description={t(`${confirm === 1 ? "One patient is" : `${confirm} patients are`} booked in that time. Their bookings will be cancelled and they'll be asked to choose a new day.`, `ওই সময়ে ${digits(lang, confirm ?? 0)} জন রোগীর বুকিং আছে। বুকিং বাতিল হবে, আর তাঁদের নতুন দিন বেছে নিতে বলা হবে।`)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>{t("Keep the days open", "দিন খোলা রাখুন")}</Button>
            <Button variant="destructive" onClick={() => close(false, confirm ?? 0)} loading={busy}>{t("Close and cancel", "বন্ধ ও বাতিল করুন")}</Button>
          </>
        }
      />
    </div>
  );
}

function BookingLink() {
  const { t } = useLang();
  const { doctor } = useDoctor();
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(`/${doctor.slug}`);
  useEffect(() => {
    const timer = setTimeout(() => setUrl(`${window.location.origin}/${doctor.slug}`), 0);
    return () => clearTimeout(timer);
  }, [doctor.slug]);

  return (
    <div id="link" className="scroll-mt-20">
      <Card title={t("Booking link", "বুকিং লিংক")} description={t("Share it on Facebook, WhatsApp or your chamber's signboard. Patients book a slot themselves.", "Facebook, WhatsApp বা চেম্বারের সাইনবোর্ডে দিন। রোগীরা নিজেরাই সময় বুক করবেন।")}>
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
            {copied ? t("Copied", "কপি হয়েছে") : t("Copy", "কপি")}
          </Button>
          <a href={`/${doctor.slug}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-ghost">
            <ExternalLink size={16} aria-hidden /> {t("Open", "খুলুন")}
          </a>
        </div>
      </Card>
    </div>
  );
}

function Password() {
  const { t } = useLang();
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
    if (!res.ok) return setError(j.error ?? t("Couldn't change the password.", "পাসওয়ার্ড বদলানো যায়নি।"));
    setCurrent("");
    setNext("");
    show({ status: "success", title: t("Password changed", "পাসওয়ার্ড বদলেছে") });
  }

  return (
    <div id="security" className="scroll-mt-20">
      <Card title={t("Password", "পাসওয়ার্ড")} description={t("Forgot it? Use “Forgot password?” on the sign-in page; a code goes to your email.", "ভুলে গেছেন? সাইন ইন পেজে “পাসওয়ার্ড ভুলে গেছেন?” চাপুন; ইমেইলে কোড যাবে।")} footer={<div className="flex justify-end"><Button onClick={save} loading={saving} disabled={!current || next.length < 8}>{t("Change password", "পাসওয়ার্ড বদলান")}</Button></div>}>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <PasswordInput label={t("Current password", "এখনকার পাসওয়ার্ড")} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          <PasswordInput label={t("New password", "নতুন পাসওয়ার্ড")} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" hint={t("At least 8 characters.", "অন্তত ৮ অক্ষর।")} />
        </div>
        {error && <p className="mt-3 text-body-2 text-status-error-dark" role="alert">{error}</p>}
      </Card>
    </div>
  );
}
