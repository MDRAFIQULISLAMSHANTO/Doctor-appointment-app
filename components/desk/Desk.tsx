"use client";
// The front desk: today's list and the coming bookings, for the doctor's
// assistant or a doctor running the desk alone. Refreshes on its own so the
// desk and the doctor see the same list.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Megaphone, Phone, PhoneCall, Plus, RefreshCw, Search } from "lucide-react";
import { Alert, Badge, Banner, Button, SegmentedControl, TextInput, useToast } from "@/components/ds";
import { LangToggle, useLang } from "@/components/i18n/LangProvider";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import { addDays } from "@/lib/doctor/format";
import { digits, longDate, phoneText, relativeDay, taka, time } from "@/lib/i18n";
import { AuthShell } from "@/components/auth/AuthShell";
import { Requests, SyncBar } from "@/components/offline/SyncBar";
import { clinicNow, parseTime as minutesOf } from "@/lib/booking/slots";
import { dayOf, overlay, walkInRow } from "@/lib/offline/overlay";
import { ageOf, forgetLists, HttpError, load as fromDesk, peek, remember, start, sync, SYNCED, useOffline, type Saved } from "@/lib/offline/store";
import { AddPatient } from "./AddPatient";
import { ChangeBooking } from "./ChangeBooking";
import { CloseSession } from "./CloseSession";
import { ChangeFee, TakeFee } from "./FeeModal";
import { PatientSheet, type SheetDo } from "./PatientSheet";
import { deskError, deskPost, paidText, sessionName, statusOf, type DeskData, type DeskVisit } from "./shared";
import { SignOut } from "./SignOut";

type Filter = "all" | "waiting" | "booked" | "done";
type Dialog = { kind: "sheet" | SheetDo; visit: DeskVisit } | { kind: "walk-in" | "book" } | { kind: "close"; session: number };

const matches = (v: DeskVisit, q: string) => {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const d = s.replace(/\D/g, "");
  return v.name.toLowerCase().includes(s) || (v.code ?? "").toLowerCase().includes(s) || (!!d && ((v.phone ?? "").includes(d) || String(v.serial) === d));
};

export function Desk({ owner }: { owner: string }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [fetched, setData] = useState<DeskData | null>(null);
  const off = useOffline();
  useEffect(() => start(owner), [owner]);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState("today");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [ahead, setAhead] = useState<DeskVisit[] | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await fromDesk<DeskData>("/api/desk", { main: true }));
      setFailed(false);
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) return void sessionOver();
      setFailed(true);
    }
  }, []);

  // Work still on this device shows as if it were sent.
  const data = useMemo(() => fetched && withSaved(fetched, off.queue), [fetched, off.queue]);
  useEffect(() => {
    if (!data) return;
    const [first, second] = data.sessions;
    remember(data.visits.map((v) => ({ ...v, today: v.date === data.date })), second && nowMinutes() >= minutesOf(first.end) ? second.n : first?.n ?? 1);
  }, [data]);

  const date = data?.date;
  const loadAhead = useCallback(async () => {
    if (!date) return;
    try {
      setAhead((await fromDesk<{ visits: DeskVisit[] }>(`/api/desk?from=${addDays(date, 1)}&to=${addDays(date, 30)}`)).visits);
    } catch { setFailed(true); }
  }, [date]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const tick = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 20_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    window.addEventListener(SYNCED, onFocus);
    return () => { clearTimeout(first); clearInterval(tick); window.removeEventListener("focus", onFocus); window.removeEventListener(SYNCED, onFocus); };
  }, [load]);
  // Free times and coming bookings, kept for when the internet drops.
  useEffect(() => {
    if (!date || !off.online) return;
    const later = setTimeout(async () => {
      if ((await ageOf("/api/desk?ahead=1")) > 15 * 60_000) await fromDesk("/api/desk?ahead=1").catch(() => {});
      const next = `/api/desk?from=${addDays(date, 1)}&to=${addDays(date, 30)}`;
      if ((await ageOf(next)) > 15 * 60_000) await fromDesk(next).catch(() => {});
    }, 5000);
    return () => clearTimeout(later);
  }, [date, off.online]);
  useEffect(() => {
    if (tab !== "bookings") return;
    const first = setTimeout(loadAhead, 0);
    return () => clearTimeout(first);
  }, [tab, loadAhead]);

  const refresh = useCallback(() => { void load(); if (tab === "bookings") void loadAhead(); }, [load, loadAhead, tab]);
  const finished = () => { setDialog(null); refresh(); };

  async function act(body: Record<string, unknown>, done?: string) {
    setBusy(typeof body.id === "string" ? body.id : String(body.action));
    const r = await deskPost(body);
    setBusy(null);
    if (r.ok) { if (done) show({ status: "success", title: done }); }
    else show({ status: "error", title: deskError(lang, r.json.error) });
    refresh();
    if (r.ok) setDialog(null);
    return r.ok;
  }

  const live = useMemo(() => (data?.visits ?? []).filter((v) => v.status !== "cancelled"), [data]);
  const waiting = live.filter((v) => v.status === "checked-in");
  const booked = live.filter((v) => v.status === "scheduled");
  const done = live.filter((v) => v.status === "checked-out" || v.status === "in-consultation");
  const taken = (data?.visits ?? []).reduce((n, v) => n + (v.paid_amount ?? 0), 0);
  const calling = live.filter((v) => v.called_at && (v.status === "checked-in" || v.status === "in-consultation"))
    .sort((a, b) => (b.called_at ?? "").localeCompare(a.called_at ?? ""))[0];
  const next = waiting.filter((v) => !v.called_at)
    .sort((a, b) => Number(b.emergency) - Number(a.emergency) || a.session - b.session || (a.serial ?? 999) - (b.serial ?? 999))[0];
  const list = q.trim() ? data?.visits ?? [] : filter === "waiting" ? waiting : filter === "booked" ? booked : filter === "done" ? done : live;
  const shown = list.filter((v) => matches(v, q));
  const twoSessions = new Set(shown.map((v) => v.session)).size > 1;
  const closedIds = new Set((data?.closed ?? []).map((c) => c.session));
  const n = (x: number) => digits(lang, x);

  const row = (v: DeskVisit, today = true) => {
    const st = statusOf(lang, v.status);
    return (
      <li key={v.id} className="rounded-16 border border-border-tertiary bg-background-primary px-4 py-3">
        <button type="button" onClick={() => setDialog({ kind: "sheet", visit: v })} className="flex w-full items-start justify-between gap-3 text-left">
          <span className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-10 bg-background-secondary text-label-2 font-semibold text-text-primary">{v.serial ? n(v.serial) : "–"}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-label-1 font-semibold text-text-primary">
                <span className="truncate">{v.name}</span>
                {v.emergency && <Badge color="red" size="sm">{t("Emergency", "জরুরি")}</Badge>}
                {v.unsynced && <Badge color="gray" size="sm">{t("Saved on device", "ডিভাইসে রাখা")}</Badge>}
              </span>
              <span className="block text-body-3 text-text-secondary">
                {[time(lang, v.time), v.walk_in && t("walk-in", "সরাসরি"), v.online && t("video", "ভিডিও"), v.phone && phoneText(v.phone)].filter(Boolean).join(" · ")}
              </span>
            </span>
          </span>
          <Badge color={v.called_at && v.status === "checked-in" ? "blue" : st.color} size="sm">{v.called_at && v.status === "checked-in" ? t("Called", "ডাকা হয়েছে") : st.label}</Badge>
        </button>
        {today && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {(v.status === "scheduled" || v.status === "no-show") && (
              <Button size="xs" loading={busy === v.id} onClick={() => act({ action: "check-in", id: v.id }, t(`${v.name} is waiting`, `${v.name} অপেক্ষায় আছেন`))}>{t("Arrived", "এসেছেন")}</Button>
            )}
            {v.paid_method ? <span className="text-label-3 text-text-secondary">{paidText(lang, v)}</span>
              : ["scheduled", "checked-in", "in-consultation", "checked-out"].includes(v.status) && (
                <Button size="xs" variant="secondary" disabled={!data?.full} onClick={() => setDialog({ kind: "fee", visit: v })}>{t("Take fee", "ফি নিন")}</Button>
              )}
          </div>
        )}
      </li>
    );
  };

  const aheadShown = (ahead ?? []).filter((v) => v.status !== "cancelled" && matches(v, q));
  const days = [...new Set(aheadShown.map((v) => v.date))];

  if (off.ended !== null) return (
    <AuthShell title={t("You've been signed out", "আপনাকে সাইন আউট করা হয়েছে")} subtitle={data ? t(`You no longer have access to ${data.doctor.name}'s desk.`, `${data.doctor.name}-এর ডেস্কে আপনার আর প্রবেশ নেই।`) : t("You no longer have access to this desk.", "এই ডেস্কে আপনার আর প্রবেশ নেই।")}>
      <p className="text-body-1 text-text-secondary">
        {off.ended > 0 && t(`The ${off.ended} change${off.ended === 1 ? "" : "s"} you saved offline went to the doctor to check. `, `ইন্টারনেট ছাড়া রাখা আপনার ${n(off.ended)}টি বদল চিকিৎসকের কাছে দেখার জন্য গেছে। `)}
        {t("If that's a mistake, ask the doctor for a new link.", "ভুল হলে চিকিৎসকের কাছে নতুন লিংক চান।")}
      </p>
      <p className="mt-6 text-body-2"><SignOut /></p>
    </AuthShell>
  );
  return (
    <div className="min-h-dvh bg-background-secondary">
      <header className="sticky top-0 z-10 border-b border-border-tertiary bg-background-primary/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2">
          <div className="flex min-w-0 items-center gap-3">
            {data?.me.doctor
              ? <Link href="/doctor" aria-label={t("Back to the doctor screen", "চিকিৎসকের স্ক্রিনে ফিরুন")} className="grid size-11 shrink-0 place-items-center rounded-control hover:bg-background-hover"><ArrowLeft size={20} aria-hidden /></Link>
              : <span className="max-sm:hidden"><Logo size={22} iconOnly /></span>}
            <div className="min-w-0">
              <p className="truncate text-label-2 font-semibold text-text-primary">{data ? t(`${data.doctor.name}'s desk`, `${data.doctor.name}-এর ডেস্ক`) : t("Front desk", "ফ্রন্ট ডেস্ক")}</p>
              <p className="truncate text-body-3 text-text-tertiary">{data ? longDate(lang, data.date) : ""}{data && !data.me.doctor ? ` · ${data.me.name}` : ""}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 text-label-3">
            <LangToggle />
            <Button size="xs" variant="ghost" iconOnly label={t("Refresh", "রিফ্রেশ")} leftIcon={<RefreshCw size={16} />} onClick={refresh} />
            {!data?.me.doctor && <SignOut className="min-h-11 whitespace-nowrap px-1 text-text-secondary hover:text-text-primary" />}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-4 pb-24">
        <SyncBar doctor={data?.me.doctor} />
        {failed && off.online && <Alert status="error" title={t("Couldn't refresh the list", "তালিকা রিফ্রেশ হয়নি")} description={t("Check the internet. The list tries again on its own.", "ইন্টারনেট দেখুন। তালিকা নিজে থেকে আবার চেষ্টা করবে।")} />}
        {data && !data.full && <Banner status="information" title={t("Some buttons open after the database update", "ডাটাবেস আপডেটের পর কিছু বাটন চালু হবে")} />}

        {!data && failed && !off.online && <Empty>{t("Today's list isn't on this device yet. It opens when you're back online.", "আজকের তালিকা এই ডিভাইসে নেই। ইন্টারনেট ফিরলে খুলবে।")}</Empty>}
        {!data ? (!failed && <div className="h-40 animate-pulse rounded-16 bg-background-tertiary" />) : (
          <>
            <SegmentedControl label={t("Show", "দেখুন")} fullWidth value={tab} onChange={(v) => { setTab(v); setQ(""); }}
              segments={[{ value: "today", label: t("Today", "আজ") }, { value: "bookings", label: t("Bookings", "বুকিং") }]} />
            <TextInput size="sm" type="search" aria-label={t("Find by name, phone, serial or Patient ID", "নাম, ফোন, সিরিয়াল বা রোগী আইডি দিয়ে খুঁজুন")} placeholder={t("Name, phone, serial or Patient ID", "নাম, ফোন, সিরিয়াল বা রোগী আইডি")}
              leftIcon={<Search size={18} aria-hidden />} value={q} onChange={(e) => setQ(e.target.value)} />

            {tab === "today" ? (
              <>
                <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={t("Today so far", "আজ এ পর্যন্ত")}>
                  <Count label={t("Waiting", "অপেক্ষায়")} value={n(waiting.length)} />
                  <Count label={t("To come", "আসা বাকি")} value={n(booked.length)} />
                  <Count label={t("Seen", "দেখা হয়েছে")} value={n(done.length)} />
                  <Count label={t("Taken", "ফি পাওয়া")} value={taka(lang, taken)} />
                </section>

                <section className="flex flex-wrap items-center justify-between gap-3 rounded-16 border border-border-tertiary bg-background-primary p-4">
                  <div className="min-w-0">
                    <p className="text-label-3 text-text-tertiary">{t("Now calling", "এখন ডাকা হচ্ছে")}</p>
                    <p className="truncate text-h5 font-semibold text-text-primary">{calling ? `${calling.serial ? `${n(calling.serial)}. ` : ""}${calling.name}` : t("No one yet", "এখনও কেউ না")}</p>
                    {next && <p className="text-body-3 text-text-secondary">{t("Next", "এরপর")}: {next.serial ? `${n(next.serial)}. ` : ""}{next.name}{next.emergency ? t(" (emergency)", " (জরুরি)") : ""}</p>}
                  </div>
                  <Button leftIcon={<Megaphone size={18} aria-hidden />} disabled={!next || !data.full} loading={!!next && busy === next.id}
                    onClick={() => next && act({ action: "call", id: next.id }, t(`Calling ${next.name}`, `${next.name}-কে ডাকা হচ্ছে`))}>{t("Call next", "পরের জনকে ডাকুন")}</Button>
                </section>

                {data.need_new_day.length > 0 && (
                  <section className="rounded-16 border border-border-tertiary bg-background-primary p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-label-1 font-semibold text-text-primary">{t(`Need a new day (${data.need_new_day.length})`, `নতুন দিন লাগবে (${n(data.need_new_day.length)})`)}</h2>
                      <Button size="xs" variant="secondary" loading={busy === "move-all"} onClick={() => act({ action: "move-all" }, t("Moved to the next free day", "পরের খালি দিনে সরানো হয়েছে"))}>{t("Move all to the next free day", "সবাইকে পরের খালি দিনে সরান")}</Button>
                    </div>
                    <ul className="mt-2 divide-y divide-border-tertiary">
                      {data.need_new_day.map((v) => (
                        <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <button type="button" className="min-w-0 text-left" onClick={() => setDialog({ kind: "sheet", visit: v })}>
                            <span className="block truncate text-label-2 font-medium text-text-primary">{v.name}</span>
                            <span className="block text-body-3 text-text-secondary">{t("Was", "ছিল")} {longDate(lang, v.date)}{v.paid_amount ? `, ${paidText(lang, v)}` : ""}</span>
                          </button>
                          <span className="flex gap-2">
                            {v.phone && <a href={`tel:${v.phone}`} aria-label={t(`Call ${v.name}`, `${v.name}-কে ফোন করুন`)} className="btn btn-xs btn-ghost btn-icon"><Phone size={16} aria-hidden /></a>}
                            <Button size="xs" variant="secondary" onClick={() => setDialog({ kind: "move", visit: v })}>{t("Choose a day", "দিন বেছে নিন")}</Button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {!data.sms && data.calls.length > 0 && (
                  <section className="rounded-16 border border-border-tertiary bg-background-primary p-4">
                    <h2 className="text-label-1 font-semibold text-text-primary">{t(`Phone these patients (${data.calls.length})`, `এই রোগীদের ফোন করুন (${n(data.calls.length)})`)}</h2>
                    <p className="mt-0.5 text-body-3 text-text-secondary">{t("Text messages aren't switched on, so they don't know yet.", "মেসেজ চালু নেই, তাই তাঁরা এখনও জানেন না।")}</p>
                    <ul className="mt-2 divide-y divide-border-tertiary">
                      {data.calls.map((c) => (
                        <li key={c.id} className="flex items-start justify-between gap-3 py-2.5">
                          <span className="min-w-0">
                            <a href={`tel:${c.to_phone}`} className="inline-flex items-center gap-1.5 text-label-2 font-medium text-text-brand"><PhoneCall size={14} aria-hidden />{phoneText(c.to_phone)}</a>
                            <span className="block text-body-3 text-text-secondary">{c.body}</span>
                          </span>
                          <Button size="xs" variant="secondary" loading={busy === c.id} onClick={() => act({ action: "called-patient", id: c.id })}>{t("Told them", "জানিয়েছি")}</Button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="max-w-full overflow-x-auto">
                    <SegmentedControl label={t("Show", "দেখুন")} size="sm" value={filter} onChange={(v) => setFilter(v as Filter)} segments={[
                      { value: "all", label: t("All", "সব"), count: live.length }, { value: "waiting", label: t("Waiting", "অপেক্ষায়"), count: waiting.length },
                      { value: "booked", label: t("Booked", "বুক করা"), count: booked.length }, { value: "done", label: t("Seen", "দেখা শেষ"), count: done.length },
                    ]} />
                  </div>
                  <Button size="sm" leftIcon={<Plus size={16} aria-hidden />} onClick={() => setDialog({ kind: "walk-in" })}>{t("Walk-in", "সরাসরি রোগী")}</Button>
                </div>

                {shown.length === 0 ? <Empty>{q ? t("No one matches that.", "কাউকে পাওয়া যায়নি।") : live.length === 0 ? t("No one booked for today yet. Add walk-ins as they arrive.", "আজ এখনও কোনো বুকিং নেই। কেউ এলে যোগ করুন।") : t("No one here.", "এখানে কেউ নেই।")}</Empty> : [1, 2].map((s) => {
                  const part = shown.filter((v) => v.session === s);
                  if (!part.length) return null;
                  return (
                    <section key={s}>
                      {twoSessions && <h2 className="mb-2 text-label-3 font-medium text-text-secondary">{sessionName(lang, s)}</h2>}
                      <ul className="flex flex-col gap-2">{part.map((v) => row(v))}</ul>
                    </section>
                  );
                })}

                {data.full && data.sessions.length > 0 && (
                  <section className="flex flex-col gap-2 pt-2">
                    {data.sessions.map((s) => {
                      const c = data.closed.find((x) => x.session === s.n);
                      return (
                        <div key={s.n} className="flex flex-wrap items-center justify-between gap-3 rounded-16 border border-border-tertiary bg-background-primary px-4 py-3">
                          <div>
                            <p className="text-label-2 font-medium text-text-primary">{data.sessions.length > 1 ? sessionName(lang, s.n) : t("Today's session", "আজকের সেশন")}</p>
                            <p className="text-body-3 text-text-secondary">
                              {closedIds.has(s.n)
                                ? t(`Closed by ${c?.closed_by ?? "the desk"}, ${taka(lang, Number(c?.summary?.collected ?? 0))} collected`, `বন্ধ করেছেন ${c?.closed_by ?? "ডেস্ক"}, ${taka(lang, Number(c?.summary?.collected ?? 0))} পাওয়া গেছে`)
                                : `${time(lang, s.start)} – ${time(lang, s.end)}${s.off ? t(", closed today", ", আজ বন্ধ") : ""}`}
                            </p>
                          </div>
                          {!closedIds.has(s.n) && <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "close", session: s.n })}>{t("Check and close", "দেখে বন্ধ করুন")}</Button>}
                        </div>
                      );
                    })}
                  </section>
                )}
              </>
            ) : (
              <>
                <Button className="self-start" leftIcon={<Plus size={18} aria-hidden />} onClick={() => setDialog({ kind: "book" })}>{off.online ? t("Book for a caller", "ফোনে বুকিং নিন") : t("Save a booking request", "বুকিং অনুরোধ রাখুন")}</Button>
                <Requests />
                {ahead === null ? <div className="h-32 animate-pulse rounded-16 bg-background-tertiary" /> : days.length === 0 ? <Empty>{q ? t("No one matches that.", "কাউকে পাওয়া যায়নি।") : t("No bookings in the next 30 days.", "আগামী ৩০ দিনে কোনো বুকিং নেই।")}</Empty> : days.map((d) => (
                  <section key={d}>
                    <h2 className="mb-2 text-label-2 font-semibold text-text-primary">{relativeDay(lang, d, data.date)}</h2>
                    <ul className="flex flex-col gap-2">{aheadShown.filter((v) => v.date === d).map((v) => row(v, false))}</ul>
                  </section>
                ))}
              </>
            )}
          </>
        )}
      </main>

      {data && dialog?.kind === "sheet" && <PatientSheet visit={dialog.visit} today={data.date} full={data.full} isDoctor={data.me.doctor} busy={busy === dialog.visit.id} act={act} open={(kind) => setDialog({ kind, visit: dialog.visit })} onClose={() => setDialog(null)} />}
      {data && dialog?.kind === "fee" && <TakeFee visit={dialog.visit} fees={data.fees} onClose={() => setDialog(null)} onDone={finished} />}
      {data && dialog?.kind === "change-fee" && <ChangeFee visit={dialog.visit} fees={data.fees} onClose={() => setDialog(null)} onDone={finished} />}
      {(dialog?.kind === "change" || dialog?.kind === "move") && <ChangeBooking visit={dialog.visit} start={dialog.kind === "move" ? "move" : "ask"} canMove={dialog.visit.status !== "checked-in"} onClose={() => setDialog(null)} onDone={finished} />}
      {data && (dialog?.kind === "walk-in" || dialog?.kind === "book") && <AddPatient mode={dialog.kind} fees={data.fees} onClose={() => setDialog(null)} onDone={finished} />}
      {dialog?.kind === "close" && <CloseSession session={dialog.session} onClose={() => setDialog(null)} onDone={finished} />}
    </div>
  );
}

const nowMinutes = () => clinicNow().minutes;

function withSaved(data: DeskData, queue: Saved[]): DeskData {
  const visits = overlay(data.visits, queue, (c): DeskVisit | null => dayOf(c) !== data.date ? null : {
    ...walkInRow(c, data.fees), called_at: null, paid_amount: null, paid_method: null, online: false, walk_in: true, cancel_reason: null, cancelled_by: null, needs_new_day: false, code: null,
  });
  return visits === data.visits ? data : { ...data, visits };
}

/** Signed out, or removed by the doctor: saved work is sent first, which finds out which. */
async function sessionOver() {
  await sync();
  if (peek().ended !== null) return;
  await forgetLists();
  window.location.replace("/login?next=/desk");
}

function Count({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-12 border border-border-tertiary bg-background-primary px-3 py-2.5">
      <p className="truncate text-h5 font-semibold text-text-primary">{value}</p>
      <p className="truncate text-body-3 text-text-tertiary">{label}</p>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className={cx("rounded-16 border border-dashed border-border-secondary px-4 py-10 text-center text-body-2 text-text-secondary")}>{children}</p>;
}
