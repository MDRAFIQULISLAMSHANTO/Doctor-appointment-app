"use client";
// Everything about the connection, above the list: no internet, work saved on
// this device, syncing, and what needs a choice afterwards (Figma section 11).
import { useState, type ReactNode } from "react";
import { Alert, Button, Checkbox, Modal, RadioGroup, useToast } from "@/components/ds";
import { deskError, methodName } from "@/components/desk/shared";
import { SlotPicker } from "@/components/desk/SlotPicker";
import { useLang } from "@/components/i18n/LangProvider";
import { ageSexLabel, dateOnly, digits, longDate, phoneText, pick, taka, time, type Lang } from "@/lib/i18n";
import { isRequest } from "@/lib/offline/overlay";
import { change, decide, removeProblem, seenSerials, takeBack, tryNow, useOffline, type Problem } from "@/lib/offline/store";
import type { Conflict, Held } from "@/lib/offline/types";
import { clock } from "./clock";
import { whatOf, whoOf } from "./words";

export function SyncBar({ doctor = false, className = "" }: { doctor?: boolean; className?: string }) {
  const { t, lang } = useLang();
  const s = useOffline();
  // Changing a fee that was taken is up to the doctor.
  const canChoose = doctor;
  const [open, setOpen] = useState<"saved" | null>(null);
  const [choose, setChoose] = useState<Conflict | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [trying, setTrying] = useState(false);
  const n = s.queue.length;
  const x = (v: number) => digits(lang, v);
  const many = (v: number) => t(`${v} change${v === 1 ? "" : "s"}`, `${x(v)}টি বদল`);
  const again = async () => { setTrying(true); await tryNow(); setTrying(false); };
  const see = n > 0 && <Button size="xs" variant="ghost" onClick={() => setOpen("saved")}>{t("See what's saved", "কী রাখা আছে দেখুন")}</Button>;

  let main: ReactNode = null;
  if (!s.online) main = (
    <Alert status="warning" live="polite"
      title={s.listAt ? t(`No internet. This list is from ${clock(lang, s.listAt)}`, `ইন্টারনেট নেই। তালিকাটি ${clock(lang, s.listAt)}-এর`) : t("No internet", "ইন্টারনেট নেই")}
      description={n ? t(`Keep working. ${many(n)} saved on this device. It syncs by itself when you're back online, and text messages go out then.`, `কাজ চালিয়ে যান। এই ডিভাইসে ${many(n)} রাখা আছে। ইন্টারনেট ফিরলে নিজে থেকেই যাবে, মেসেজও তখন যাবে।`) : t("Keep working. Your work is saved on this device. It syncs by itself when you're back online.", "কাজ চালিয়ে যান। আপনার কাজ এই ডিভাইসে রাখা থাকবে। ইন্টারনেট ফিরলে নিজে থেকেই যাবে।")}
      action={<><Button size="xs" variant="secondary" loading={trying} onClick={again}>{t("Try now", "এখন চেষ্টা করুন")}</Button>{see}</>} />
  );
  else if (s.phase === "syncing" && n) main = <Alert status="information" live="polite" title={t(`Back online. Syncing ${many(n)}`, `ইন্টারনেট ফিরেছে। ${many(n)} পাঠানো হচ্ছে`)} description={t("Keep working. You don't need to wait.", "কাজ চালিয়ে যান। অপেক্ষা করতে হবে না।")} />;
  else if (n) main = (
    <Alert status="warning" live="polite" title={t(`${many(n)} not synced yet`, `${many(n)} এখনও পাঠানো হয়নি`)} description={t("We couldn't reach BookMyDoc. Everything is safe on this device.", "BookMyDoc-এ পৌঁছানো যায়নি। সবকিছু এই ডিভাইসে নিরাপদ আছে।")}
      action={<><Button size="xs" variant="secondary" loading={trying} onClick={again}>{t("Try again", "আবার চেষ্টা করুন")}</Button>{see}</>} />
  );
  else if (s.phase === "done" && s.sent > 0 && !s.serials.length) main = <Alert status="success" live="polite" title={t("Everything is synced", "সব পাঠানো হয়েছে")} description={t(`${many(s.sent)} sent from this device.`, `এই ডিভাইস থেকে ${many(s.sent)} গেছে।`)} />;

  const staff = [...new Set(s.notices.held.map((h) => h.staff))];
  const requests = s.problems.filter((p) => isRequest(p.change));
  const refused = s.problems.filter((p) => !isRequest(p.change));
  const lost = s.online ? s.notices.offline : [];
  if (!main && !s.serials.length && !s.problems.length && !s.notices.conflicts.length && !staff.length && !lost.length) return null;

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {main}
      {s.serials.length > 0 && (
        <Alert status="warning" title={t("Everything is synced. Please check:", "সব পাঠানো হয়েছে। দেখে নিন:")} onDismiss={() => void seenSerials()}
          description={<ul>{s.serials.map((c, i) => <li key={i}>{t(`${c.name} is now serial ${c.to}, not ${c.from}. Tell them, someone else took ${c.from} while you were offline.`, `${c.name}-এর সিরিয়াল এখন ${x(c.to)}, ${x(c.from)} নয়। তাঁকে জানান, ইন্টারনেট না থাকার সময় ${x(c.from)} অন্য কেউ নিয়েছেন।`)}</li>)}</ul>} />
      )}
      {requests.map((p) => <NewTime key={p.change.ref} p={p} />)}
      {refused.length > 0 && (
        <Alert status="error" title={t("Some saved work couldn't be added", "রাখা কিছু কাজ যোগ করা যায়নি")}
          description={<ul className="flex flex-col gap-1.5">{refused.map((p) => (
            <li key={p.change.ref} className="flex flex-wrap items-center gap-x-3 gap-y-1"><span>{whoOf(lang, p.change)}, {whatOf(lang, p.change)}: {deskError(lang, p.error)}</span><Button size="xs" variant="ghost" onClick={() => void removeProblem(p.change.ref)}>{t("Remove", "সরান")}</Button></li>
          ))}</ul>} />
      )}
      {s.notices.conflicts.map((c) => (
        <Alert key={c.id} status="warning"
          title={c.kind === "payment" ? t(`${c.name}'s payment was recorded twice`, `${c.name}-এর ফি দুবার রাখা হয়েছে`) : t(`Two versions of ${c.name}'s medicines`, `${c.name}-এর ওষুধের দুটি সংস্করণ`)}
          description={c.kind === "payment"
            ? t(`${money(lang, c.first)} by ${c.first.by ?? "the desk"}, and ${money(lang, c.second)} by ${c.second.by}. We count the first until ${canChoose ? "you choose" : "the doctor chooses"}.`, `${c.first.by ?? "ডেস্ক"}: ${money(lang, c.first)}, আর ${c.second.by}: ${money(lang, c.second)}। ${canChoose ? "আপনি" : "চিকিৎসক"} না বাছা পর্যন্ত প্রথমটি ধরা হবে।`)
            : t("They were written on two devices while one was offline. The patient sees the first until you choose.", "একটি ডিভাইসে ইন্টারনেট না থাকার সময় দুই জায়গায় লেখা হয়েছে। আপনি না বাছা পর্যন্ত রোগী প্রথমটি দেখবেন।")}
          action={canChoose ? <Button size="xs" variant="secondary" disabled={!s.online} onClick={() => setChoose(c)}>{t("Choose the right one", "সঠিকটি বেছে নিন")}</Button> : undefined} />
      ))}
      {doctor && staff.map((name) => {
        const count = s.notices.held.filter((h) => h.staff === name).length;
        return <Alert key={name} status="warning" title={t(`Check ${many(count)} from ${name}`, `${name}-এর ${many(count)} দেখে নিন`)} description={t("They saved these offline, and synced after you removed them. Nothing is added until you check.", "এগুলো ইন্টারনেট ছাড়া রাখা হয়েছিল, আর আপনি তাঁকে সরানোর পরে এসেছে। আপনি না দেখা পর্যন্ত কিছু যোগ হবে না।")}
          action={<Button size="xs" variant="secondary" disabled={!s.online} onClick={() => setChecking(name)}>{t("Check the changes", "বদলগুলো দেখুন")}</Button>} />;
      })}
      {lost.map((d, i) => <LostDevice key={i} {...d} />)}

      {open === "saved" && <Modal open onClose={() => setOpen(null)} title={t("Saved on this device", "এই ডিভাইসে রাখা আছে")} description={t("Not synced yet. It stays here if you close the app or the phone restarts.", "এখনও পাঠানো হয়নি। অ্যাপ বন্ধ করলে বা ফোন রিস্টার্ট হলেও এখানে থাকবে।")}
        footer={<Button variant="secondary" onClick={() => setOpen(null)}>{t("Close list", "তালিকা বন্ধ করুন")}</Button>}>
        <ul className="divide-y divide-border-tertiary">
          {s.queue.map((c) => (
            <li key={c.ref} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0"><span className="block truncate text-label-2 font-medium text-text-primary">{whoOf(lang, c)}</span><span className="block text-body-3 text-text-secondary">{whatOf(lang, c)}</span></span>
              <span className="shrink-0 text-body-3 text-text-tertiary">{clock(lang, c.at)}</span>
            </li>
          ))}
          {!n && <li className="py-4 text-body-2 text-text-secondary">{t("Everything is synced.", "সব পাঠানো হয়েছে।")}</li>}
        </ul>
      </Modal>}
      {choose && <Choose c={choose} onClose={() => setChoose(null)} />}
      {checking && <CheckHeld name={checking} list={s.notices.held.filter((h) => h.staff === checking)} onClose={() => setChecking(null)} />}
    </div>
  );
}

const money = (lang: Lang, p: { amount: number | null; method: string | null }) => `${taka(lang, p.amount ?? 0, { free: true })}${p.method && p.method !== "free" ? `, ${methodName(lang, p.method)}` : ""}`;

export function LostDevice({ name, since, doctor, closing = false }: { name: string; since: string; doctor: boolean; closing?: boolean }) {
  const { t, lang } = useLang();
  const at = clock(lang, since);
  return <Alert status="warning" title={t(`${name}'s device is offline`, `${name}-এর ডিভাইসে ইন্টারনেট নেই`)}
    description={closing ? t("It may still have visits or payments to send. Close after it's back, or the totals can change.", "এতে এখনও না-পাঠানো ভিজিট বা ফি থাকতে পারে। সংযোগ ফিরলে বন্ধ করুন, নইলে হিসাব বদলাতে পারে।")
      : doctor ? t(`Calls and finished visits since ${at} aren't here yet. They come by themselves.`, `${at}-এর পরের ডাকা ও শেষ হওয়া ভিজিট এখনও আসেনি। নিজে থেকেই আসবে।`) : t(`Arrivals and payments since ${at} aren't here yet. They come by themselves.`, `${at}-এর পরের আসা রোগী ও ফি এখনও আসেনি। নিজে থেকেই আসবে।`)} />;
}

/** A booking asked for offline whose time was taken first. */
function NewTime({ p }: { p: Problem }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(String(p.change.body.date));
  const [slot, setSlot] = useState("");
  const [busy, setBusy] = useState(false);
  const name = p.change.label.name;
  async function book() {
    setBusy(true);
    const r = await change("desk", { ...p.change.body, date, time_slot: slot }, p.change.label);
    setBusy(false);
    if (!r.ok) return show({ status: "error", title: deskError(lang, r.json.error) });
    await removeProblem(p.change.ref);
    show({ status: "success", title: r.json.queued ? t("Request saved", "অনুরোধ রাখা হয়েছে") : t(`${name} is booked`, `${name}-এর বুকিং হয়েছে`), description: `${longDate(lang, date)}, ${time(lang, slot)}` });
  }
  return (
    <>
      <Alert status="warning" title={t(`${name} needs a new time`, `${name}-এর নতুন সময় লাগবে`)}
        description={`${longDate(lang, String(p.change.body.date))}, ${time(lang, String(p.change.body.time_slot))}: ${deskError(lang, p.error)}`}
        action={<><Button size="xs" variant="secondary" onClick={() => setOpen(true)}>{t("Choose a new time", "নতুন সময় বেছে নিন")}</Button><Button size="xs" variant="ghost" onClick={() => void removeProblem(p.change.ref)}>{t("Remove", "সরান")}</Button></>} />
      {open && <Modal open onClose={() => setOpen(false)} size="md" title={t("Choose a new time", "নতুন সময় বেছে নিন")} description={name}
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>{t("Back", "ফিরে যান")}</Button><Button disabled={!slot} loading={busy} onClick={book}>{t("Book", "বুক করুন")}</Button></>}>
        <SlotPicker date={date} onDate={setDate} value={slot} onPick={setSlot} />
      </Modal>}
    </>
  );
}

function Choose({ c, onClose }: { c: Conflict; onClose: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [keep, setKeep] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pay = c.kind === "payment";
  async function save() {
    setBusy(true);
    const r = await decide({ resolve: c.id, keep });
    setBusy(false);
    if (!r.ok) show({ status: "error", title: deskError(lang, r.json.error) });
    else show({ status: "success", title: pay ? t("Payment kept", "ফি রাখা হয়েছে") : t("Prescription kept", "প্রেসক্রিপশন রাখা হয়েছে") });
    onClose();
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rx = (r: any) => (
    <span className="mt-1 block space-y-0.5">
      {r.diagnosis && <span className="block font-medium text-text-primary">{r.diagnosis}</span>}
      {(r.medicines ?? []).map((m: { name: string; dosage: string; frequency: string; duration: string }, i: number) => <span key={i} className="block">{[m.name, m.dosage, m.frequency, m.duration].filter(Boolean).join(" · ")}</span>)}
      {[r.complaints, r.investigations, r.advice].filter(Boolean).map((x: string, i: number) => <span key={`t${i}`} className="block whitespace-pre-line">{x}</span>)}
    </span>
  );
  const at = (v: unknown) => (typeof v === "string" ? `${dateOnly(lang, v)}, ${clock(lang, v)}` : "");
  return (
    <Modal open onClose={onClose} size="md" title={pay ? t("Which payment is right?", "কোন ফি সঠিক?") : t("Which version is right?", "কোন সংস্করণ সঠিক?")}
      description={`${c.name}${c.serial ? t(`, serial ${c.serial}`, `, সিরিয়াল ${digits(lang, c.serial)}`) : ""}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Decide later", "পরে ঠিক করব")}</Button><Button disabled={!keep} loading={busy} onClick={save}>{pay ? t("Keep this payment", "এই ফি রাখুন") : t("Keep this version", "এই সংস্করণ রাখুন")}</Button></>}>
      <RadioGroup name="which" legend={t("Choose one", "একটি বেছে নিন")} value={keep} onChange={setKeep} options={pay ? [
        { value: "first", label: money(lang, c.first), description: t(`${c.first.by ?? "The desk"}. Synced first.`, `${c.first.by ?? "ডেস্ক"}। আগে এসেছে।`) },
        { value: "second", label: money(lang, c.second), description: t(`${c.second.by}. Saved offline.`, `${c.second.by}। ইন্টারনেট ছাড়া রাখা।`) },
      ] : [
        { value: "first", label: t("Synced first", "আগে এসেছে"), description: <>{at(c.first.at)}{rx(c.first)}</> },
        { value: "second", label: t("Saved offline", "ইন্টারনেট ছাড়া রাখা"), description: <>{at(c.second.at)}{rx(c.second)}</> },
      ]} />
      {!pay && <p className="mt-3 text-body-3 text-text-secondary">{t("The other one stays in the earlier versions.", "অন্যটি আগের সংস্করণে থাকবে।")}</p>}
    </Modal>
  );
}

/** Everything else that gets saved with a new visit, so nothing is added unseen. */
function detailsOf(lang: Lang, h: Held): string[] {
  const b = h.change.body;
  if (b.action !== "walk-in" && b.action !== "book") return [];
  const p = (en: string, bn: string) => pick(lang, en, bn);
  const age = b.age ? Number(b.age) : null;
  return [
    b.emergency === true ? p("Marked as an emergency, goes next", "জরুরি বলা আছে, এর পরেই দেখানো হবে") : "",
    [ageSexLabel(lang, age, b.gender ? String(b.gender) : null), b.phone ? phoneText(String(b.phone)) : b.patient_id ? "" : p("no phone", "ফোন নেই")].filter(Boolean).join(", "),
    h.service ? p(`For: ${h.service}`, `সেবা: ${h.service}`) : "",
    b.problem ? p(`Problem: ${b.problem}`, `সমস্যা: ${b.problem}`) : "",
  ].filter(Boolean);
}

function CheckHeld({ name, list, onClose }: { name: string; list: Held[]; onClose: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  // Nothing is ticked to begin with: each one is the doctor's own yes.
  const [on, setOn] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"add" | "drop" | null>(null);
  const keep = list.filter((h) => on.has(h.id)).map((h) => h.id);
  const rest = list.filter((h) => !on.has(h.id)).map((h) => h.id);
  async function save(what: "add" | "drop") {
    setBusy(what);
    const r = await decide({ held: what === "add" ? { keep, drop: [] } : { keep: [], drop: rest } });
    setBusy(null);
    if (!r.ok) return show({ status: "error", title: deskError(lang, r.json.error) });
    const problems = (r.json.problems as { name: string; error: string }[]) ?? [];
    show(problems.length
      ? { status: "warning", title: t("Some couldn't be added", "কিছু যোগ করা যায়নি"), description: problems.map((p) => `${p.name || t("Patient", "রোগী")}: ${deskError(lang, p.error)}`).join(" ") }
      : { status: "success", title: what === "add" ? t("Changes added", "বদলগুলো যোগ হয়েছে") : t("Changes removed", "বদলগুলো বাদ দেওয়া হয়েছে") });
    if (what === "add" ? !rest.length : !keep.length) onClose();
    else setOn(new Set());
  }
  return (
    <Modal open onClose={onClose} size="md" title={t(`Changes from ${name}`, `${name}-এর বদল`)} description={t(`Tick what is right. ${name} still has no access. The times come from their device, so check anything that looks odd.`, `যা ঠিক তাতে টিক দিন। ${name}-এর প্রবেশ বন্ধই আছে। সময়গুলো তাঁর ডিভাইসের, তাই অদ্ভুত লাগলে যাচাই করুন।`)}
      footer={<>
        <Button variant="secondary" disabled={!rest.length || !!busy} loading={busy === "drop"} onClick={() => save("drop")}>{t(`Remove the ${rest.length} not ticked`, `টিক না দেওয়া ${digits(lang, rest.length)}টি বাদ দিন`)}</Button>
        <Button disabled={!keep.length || !!busy} loading={busy === "add"} onClick={() => save("add")}>{t(`Add ${keep.length} change${keep.length === 1 ? "" : "s"}`, `${digits(lang, keep.length)}টি বদল যোগ করুন`)}</Button>
      </>}>
      <ul className="flex flex-col gap-3">
        {list.map((h) => (
          <li key={h.id}><Checkbox checked={on.has(h.id)} disabled={!h.known} onChange={(e) => setOn((o) => { const s = new Set(o); if (e.target.checked) s.add(h.id); else s.delete(h.id); return s; })}
            label={h.known ? whoOf(lang, h.change) : t("We can't tell who this is for", "এটি কার, বোঝা যাচ্ছে না")}
            description={<>
              <span className="block">{t(`${whatOf(lang, h.change)}. Their device says ${clock(lang, h.change.at)}, reached us ${clock(lang, h.got)}`, `${whatOf(lang, h.change)}। ডিভাইসের সময় ${clock(lang, h.change.at)}, পৌঁছেছে ${clock(lang, h.got)}`)}</span>
              {detailsOf(lang, h).map((d, i) => <span key={i} className="block break-words text-text-primary">{d}</span>)}
            </>} /></li>
        ))}
      </ul>
    </Modal>
  );
}

/** Bookings asked for without internet: not booked yet. */
export function Requests() {
  const { t, lang } = useLang();
  const s = useOffline();
  const list = s.queue.filter(isRequest);
  if (!list.length) return null;
  return (
    <section className="rounded-16 border border-border-tertiary bg-background-primary p-4">
      <h2 className="text-label-1 font-semibold text-text-primary">{t(`Waiting to be confirmed (${list.length})`, `নিশ্চিত হওয়ার অপেক্ষায় (${digits(lang, list.length)})`)}</h2>
      <p className="mt-0.5 text-body-3 text-text-secondary">{t("Not booked yet. We check the times when you're back online.", "এখনও বুক হয়নি। ইন্টারনেট ফিরলে সময় খালি আছে কি না দেখা হবে।")}</p>
      <ul className="mt-2 divide-y divide-border-tertiary">
        {list.map((c) => (
          <li key={c.ref} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-label-2 font-medium text-text-primary">{c.label.name}</span>
              <span className="block text-body-3 text-text-secondary">{t("Asked for", "চেয়েছেন")} {longDate(lang, String(c.body.date))}, {time(lang, String(c.body.time_slot))}</span>
            </span>
            <Button size="xs" variant="ghost" disabled={s.phase === "syncing"} onClick={() => void takeBack(c.ref)}>{t("Remove", "সরান")}</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
