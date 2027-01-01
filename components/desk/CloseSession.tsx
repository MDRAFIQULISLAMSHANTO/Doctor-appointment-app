"use client";
// Check and close a session: who came, what was taken, and what happens to
// people who weren't seen. The doctor leaving early uses the same screen.
import { useEffect, useState } from "react";
import { Alert, Button, Modal, RadioGroup, TextInput } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import type { CloseSummary } from "@/lib/booking/desk";
import { digits, taka } from "@/lib/i18n";
import { LostDevice } from "@/components/offline/SyncBar";
import { useOffline } from "@/lib/offline/store";
import { deskError, deskPost, methodName, sessionName } from "./shared";

export function CloseSession({ session, leave = false, onClose, onDone }: { session: number; leave?: boolean; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useLang();
  const [s, setS] = useState<CloseSummary | null>(null);
  const [failed, setFailed] = useState("");
  const [unseen, setUnseen] = useState("link");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ moved: number; told: number } | null>(null);
  const [tries, setTries] = useState(0);
  const { online, queue, notices } = useOffline();

  useEffect(() => {
    let live = true;
    fetch(`/api/desk?close=${session}`, { cache: "no-store" })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; })
      .then((j) => { if (live) { setS(j.summary); setFailed(""); } })
      .catch((e) => live && setFailed(e instanceof Error ? e.message : " "));
    return () => { live = false; };
  }, [session, tries, online, queue.length]);

  const rearrange = s ? s.unseen + (leave ? s.not_arrived : 0) : 0;
  const n = (x: number) => digits(lang, x);

  async function close() {
    setBusy(true);
    const r = await deskPost({ action: "close-session", session, leave, unseen: unseen === "next-free" ? "next-free" : "link", reason });
    setBusy(false);
    if (!r.ok) return setFailed(String(r.json.error ?? " "));
    setFailed("");
    setS((r.json.summary as CloseSummary) ?? s);
    setDone({ moved: Number(r.json.moved ?? 0), told: Number(r.json.told ?? 0) });
  }

  const finish = () => (done ? onDone() : onClose());
  return (
    <Modal open onClose={finish} size="md"
      title={done ? t("Session closed", "সেশন বন্ধ হয়েছে") : leave ? t("Leave early today", "আজ আগে চলে যাচ্ছি") : t("Check and close", "দেখে বন্ধ করুন")}
      description={sessionName(lang, session)}
      footer={done ? <Button onClick={onDone}>{t("Done", "ঠিক আছে")}</Button> : <>
        <Button variant="secondary" onClick={onClose}>{t("Back", "ফিরে যান")}</Button>
        <Button loading={busy} disabled={!s || !online || queue.length > 0 || (leave && !reason.trim())} onClick={close}>{leave ? t("Stop today's session", "আজকের সেশন থামান") : t("Close session", "সেশন বন্ধ করুন")}</Button>
      </>}>
      <div className="flex flex-col gap-4">
        {!done && (!online || queue.length > 0) && <Alert status="warning" title={online ? t("Your saved work is still syncing", "আপনার রাখা কাজ এখনও যাচ্ছে") : t("You can't close while offline", "ইন্টারনেট ছাড়া বন্ধ করা যায় না")} description={t("You can still record payments. Close when you're back online and everything is synced.", "ফি রাখতে পারবেন। ইন্টারনেট ফিরে সব পাঠানো হলে বন্ধ করুন।")} />}
        {!done && online && notices.offline.map((d, i) => <LostDevice key={i} {...d} closing />)}
        {failed && online && <Alert status="error" title={deskError(lang, failed)} action={!s ? <Button size="xs" variant="secondary" onClick={() => setTries((x) => x + 1)}>{t("Try again", "আবার চেষ্টা করুন")}</Button> : undefined} />}
        {done && (done.moved > 0 || done.told > 0) && (
          <Alert status="information" title={[
            done.moved ? t(`${done.moved} moved to the next free day`, `${n(done.moved)} জনকে পরের খালি দিনে সরানো হয়েছে`) : "",
            done.told ? t(`${done.told} need a new day`, `${n(done.told)} জনের নতুন দিন লাগবে`) : "",
          ].filter(Boolean).join(", ")} />
        )}
        {!s ? !failed && online && <p className="text-body-2 text-text-secondary">{t("Adding up…", "হিসাব হচ্ছে…")}</p> : (
          <>
            <dl className="divide-y divide-border-tertiary rounded-12 border border-border-tertiary">
              <Line label={t("Seen", "দেখা হয়েছে")} value={n(s.seen)} />
              <Line label={t("Didn't come", "আসেননি")} value={n(s.no_shows + (done || leave ? 0 : s.not_arrived))} />
              {!done && <Line label={t("Came but not seen", "এসেছেন, দেখা হয়নি")} value={n(s.unseen)} />}
              {leave && !done && <Line label={t("Still to come", "এখনও আসেননি")} value={n(s.not_arrived)} />}
              <Line label={t("Fees", "মোট ফি")} value={taka(lang, s.fees)} />
              {Object.entries(s.by_method).map(([m, v]) => <Line key={m} label={t(`Collected, ${methodName(lang, m)}`, `পাওয়া গেছে, ${methodName(lang, m)}`)} value={taka(lang, v)} />)}
              {s.given_back > 0 && <Line label={t("Given back", "ফেরত দেওয়া হয়েছে")} value={taka(lang, s.given_back)} />}
              <Line label={t("Collected in all", "মোট পাওয়া গেছে")} value={taka(lang, s.collected)} strong />
            </dl>
            {s.unpaid.length > 0 && (
              <Alert status="warning" title={t("Seen, but no payment saved", "দেখা হয়েছে, কিন্তু ফি রাখা হয়নি")}
                description={s.unpaid.map((u) => `${u.serial ? `${n(u.serial)}. ` : ""}${u.name} ${taka(lang, u.fee)}`).join(", ")} />
            )}
            {!done && leave && <TextInput label={t("Why?", "কেন?")} hint={t("Patients see this.", "রোগীরা এটি দেখবেন।")} value={reason} onChange={(e) => setReason(e.target.value.slice(0, 120))} />}
            {!done && rearrange > 0 && (
              <RadioGroup name="unseen" legend={t(`${rearrange} still need to be seen`, `${n(rearrange)} জনকে এখনও দেখা বাকি`)} value={unseen} onChange={setUnseen} options={[
                { value: "link", label: t("Let them choose a new day", "তাঁরা নতুন দিন বেছে নেবেন"), description: t("They're listed under Need a new day until they have one.", "নতুন দিন না হওয়া পর্যন্ত তাঁরা তালিকায় থাকবেন।") },
                { value: "next-free", label: t("Move them to the next free day", "পরের খালি দিনে সরান"), description: t("Each gets the first free time.", "প্রত্যেকে প্রথম খালি সময় পাবেন।") },
              ]} />
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5">
      <dt className="text-body-2 text-text-secondary">{label}</dt>
      <dd className={strong ? "text-label-1 font-semibold text-text-primary" : "text-label-2 font-medium text-text-primary"}>{value}</dd>
    </div>
  );
}
