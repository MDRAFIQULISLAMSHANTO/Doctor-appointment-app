"use client";
// BookMyDoc staff: check doctors' plan payments against the bKash / Nagad
// statement, and set prices, limits, the numbers doctors pay to and the
// support contact.
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Banner, Button, Card, Modal, TextArea, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { dateOnly, taka, type Lang } from "@/lib/i18n";

type Pay = {
  id: string; doctor_id: string; plan: "starter" | "pro"; period: "month" | "year"; amount: number; method: "bkash" | "nagad";
  trx_id: string; status: "pending" | "confirmed" | "rejected"; note: string | null; ends_at: string | null; decided_at: string | null;
  decided_by: string | null; created_at: string;
  doctors: { name: string; slug: string; phone: string | null; plan: string | null; plan_until: string | null } | null;
};
type Prices = { free: { limit: number | null }; starter: { limit: number | null; month: number; year: number }; pro: { limit: number | null; month: number; year: number } };
type Settings = { full: boolean; plans: Prices; payment_numbers: { bkash: string; nagad: string }; support: { phone: string; email: string } };

const METHOD = { en: { bkash: "bKash", nagad: "Nagad" }, bn: { bkash: "বিকাশ", nagad: "নগদ" } } as const;
const PLAN = { en: { starter: "Starter", pro: "Pro" }, bn: { starter: "স্টার্টার", pro: "প্রো" } } as const;
const TERM = { en: { month: "a month", year: "a year" }, bn: { month: "এক মাস", year: "এক বছর" } } as const;
const when = (lang: Lang, iso: string) => new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function PaymentsDesk() {
  const { show } = useToast();
  const { t, lang } = useLang();
  const [pending, setPending] = useState<Pay[] | null>(null);
  const [decided, setDecided] = useState<Pay[]>([]);
  const [full, setFull] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Pay | null>(null);
  const [confirming, setConfirming] = useState<Pay | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    fetch("/api/super-admin/payments")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { full: boolean; pending: Pay[]; decided: Pay[] }) => { setFull(j.full); setPending(j.pending); setDecided(j.decided); })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  async function decide(p: Pay, action: "confirm" | "reject", why = "") {
    setBusy(p.id);
    const r = await fetch("/api/super-admin/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, action, note: why }) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) { show({ status: "error", title: (lang === "en" && j.error) || t("Couldn't save. Try again.", "রাখা যায়নি। আবার চেষ্টা করুন।") }); load(); return; }
    show({ status: "success", title: action === "confirm" ? t(`${p.doctors?.name ?? "Doctor"} is on ${PLAN.en[p.plan]} until ${dateOnly(lang, j.ends_at)}`, `${p.doctors?.name ?? "চিকিৎসক"} ${dateOnly(lang, j.ends_at)} পর্যন্ত ${PLAN.bn[p.plan]} প্ল্যানে`) : t("Payment marked as not found", "পাওয়া যায়নি বলে রাখা হয়েছে") });
    setRejecting(null); setConfirming(null); setNote("");
    load();
  }

  return (
    <div className="space-y-6">
      {failed && <Alert status="error" title={t("Couldn't load payments", "পেমেন্ট আনা যায়নি")} description={t("Check your connection and refresh the page.", "ইন্টারনেট দেখে পেজটি আবার খুলুন।")} />}
      {!full && <Banner status="warning" title={t("Run the database update first", "আগে ডেটাবেস আপডেট চালান")} description={t("Paste supabase/RUN_THIS_ONCE.sql into the Supabase SQL editor. Payments and settings start working after that.", "supabase/RUN_THIS_ONCE.sql ফাইলটি Supabase SQL editor-এ চালান। তারপর পেমেন্ট ও সেটিংস কাজ করবে।")} />}

      <Card title={t("Payments to check", "যাচাই করার পেমেন্ট")} description={t("Find each transaction ID in the bKash or Nagad statement before confirming. Confirming starts the plan straight away.", "নিশ্চিত করার আগে বিকাশ বা নগদ স্টেটমেন্টে প্রতিটি ট্রানজেকশন আইডি মিলিয়ে নিন। নিশ্চিত করলেই প্ল্যান চালু হয়।")}>
        <div className="mt-4">
          {pending === null ? (
            <div className="h-24 animate-pulse rounded-12 bg-background-tertiary" />
          ) : pending.length === 0 ? (
            <p className="text-body-2 text-text-secondary">{t("Nothing waiting. New payments show here as doctors send them.", "অপেক্ষায় কিছু নেই। চিকিৎসকেরা পাঠালে এখানে দেখাবে।")}</p>
          ) : (
            <ul className="divide-y divide-border-tertiary">
              {pending.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-label-2 font-semibold text-text-primary">{p.doctors?.name ?? t("Unknown doctor", "অজানা চিকিৎসক")} <span className="font-normal text-text-tertiary">/{p.doctors?.slug}</span></p>
                    <p className="text-body-3 text-text-secondary">
                      {PLAN[lang][p.plan]}, {TERM[lang][p.period]} · {taka(lang, p.amount)}, {METHOD[lang][p.method]} · {t("sent", "পাঠানো")} {when(lang, p.created_at)}
                    </p>
                    <p className="mt-1 font-mono text-label-2 tracking-wide text-text-primary">{p.trx_id}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={busy === p.id} onClick={() => { setRejecting(p); setNote(""); }}>{t("Not found", "পাওয়া যায়নি")}</Button>
                    <Button size="sm" loading={busy === p.id} onClick={() => setConfirming(p)}>{t("Confirm", "নিশ্চিত করুন")}</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card title={t("Recently decided", "সম্প্রতি যাচাই করা")}>
        <div className="mt-4">
          {decided.length === 0 ? (
            <p className="text-body-2 text-text-secondary">{t("No decisions yet.", "এখনও কিছু যাচাই হয়নি।")}</p>
          ) : (
            <ul className="divide-y divide-border-tertiary">
              {decided.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-label-2 font-medium text-text-primary">{p.doctors?.name ?? t("Unknown doctor", "অজানা চিকিৎসক")} · {PLAN[lang][p.plan]}, {TERM[lang][p.period]} · {taka(lang, p.amount)}</p>
                    <p className="text-body-3 text-text-secondary">
                      {METHOD[lang][p.method]} {p.trx_id}{p.decided_at ? ` · ${when(lang, p.decided_at)}` : ""}{p.status === "confirmed" && p.ends_at ? ` · ${t(`until ${dateOnly(lang, p.ends_at)}`, `${dateOnly(lang, p.ends_at)} পর্যন্ত`)}` : ""}{p.note ? ` · ${p.note}` : ""}
                    </p>
                  </div>
                  {p.status === "confirmed" ? <Badge color="green" size="sm">{t("Confirmed", "নিশ্চিত")}</Badge> : <Badge color="red" size="sm">{t("Not found", "পাওয়া যায়নি")}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <SettingsForm />

      <Modal
        open={!!confirming}
        onClose={() => setConfirming(null)}
        title={t("Confirm this payment?", "পেমেন্টটি নিশ্চিত করবেন?")}
        description={confirming ? t(`${confirming.doctors?.name ?? "The doctor"} moves to ${PLAN.en[confirming.plan]} for ${TERM.en[confirming.period]}. Only confirm if ${confirming.trx_id} is in the ${METHOD.en[confirming.method]} statement for ${taka(lang, confirming.amount)}.`, `${confirming.doctors?.name ?? "চিকিৎসক"} ${TERM.bn[confirming.period]}ের জন্য ${PLAN.bn[confirming.plan]} প্ল্যানে যাবেন। ${METHOD.bn[confirming.method]} স্টেটমেন্টে ${confirming.trx_id} ও ${taka(lang, confirming.amount)} মিললে তবেই নিশ্চিত করুন।`) : ""}
        size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => setConfirming(null)}>{t("Back", "ফিরে যান")}</Button>
          <Button loading={busy === confirming?.id} onClick={() => confirming && decide(confirming, "confirm")}>{t("Confirm payment", "পেমেন্ট নিশ্চিত করুন")}</Button>
        </>}
      />

      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title={t("Mark as not found", "পাওয়া যায়নি লিখুন")}
        description={t("The doctor sees this note on their Plan page.", "চিকিৎসক এই নোট তাঁর প্ল্যান পেজে দেখবেন।")}
        type="destructive"
        size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => setRejecting(null)}>{t("Back", "ফিরে যান")}</Button>
          <Button variant="destructive" disabled={!note.trim()} loading={busy === rejecting?.id} onClick={() => rejecting && decide(rejecting, "reject", note)}>{t("Mark as not found", "পাওয়া যায়নি লিখুন")}</Button>
        </>}
      >
        <TextArea label={t("Why", "কারণ")} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("No payment with this transaction ID. Please check and send it again.", "এই ট্রানজেকশন আইডিতে কোনো পেমেন্ট নেই। দেখে আবার পাঠান।")} maxLength={200} rows={3} />
      </Modal>
    </div>
  );
}

function SettingsForm() {
  const { show } = useToast();
  const { t, lang } = useLang();
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/super-admin/settings").then((r) => (r.ok ? r.json() : null)).then((j) => j && setS(j)).catch(() => {});
  }, []);
  if (!s) return <div className="h-40 animate-pulse rounded-16 bg-background-tertiary" />;

  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const setPlan = (k: "free" | "starter" | "pro", f: "limit" | "month" | "year", v: string) =>
    setS({ ...s, plans: { ...s.plans, [k]: { ...s.plans[k], [f]: f === "limit" ? num(v) : Number(v || 0) } } });

  async function save() {
    if (!s) return;
    setSaving(true);
    const r = await fetch("/api/super-admin/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plans: s.plans, payment_numbers: s.payment_numbers, support: s.support }) });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    show(r.ok ? { status: "success", title: t("Settings saved", "সেটিংস রাখা হয়েছে") } : { status: "error", title: (lang === "en" && j.error) || t("Couldn't save. Try again.", "রাখা যায়নি। আবার চেষ্টা করুন।") });
  }

  return (
    <Card title={t("Prices, numbers and support", "দাম, নম্বর ও সাহায্য")} description={t("Doctors see these on their Plan and Help pages.", "চিকিৎসকেরা এগুলো প্ল্যান ও সাহায্য পেজে দেখেন।")} footer={<Button loading={saving} disabled={!s.full} onClick={save}>{t("Save settings", "সেটিংস রাখুন")}</Button>}>
      <div className="mt-4 grid gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput label={t("Free: appointments a month", "ফ্রি: মাসে অ্যাপয়েন্টমেন্ট")} inputMode="numeric" value={s.plans.free.limit ?? ""} onChange={(e) => setPlan("free", "limit", e.target.value)} />
          <TextInput label={t("Starter: appointments a month", "স্টার্টার: মাসে অ্যাপয়েন্টমেন্ট")} inputMode="numeric" value={s.plans.starter.limit ?? ""} onChange={(e) => setPlan("starter", "limit", e.target.value)} />
          <TextInput label={t("Pro: appointments a month", "প্রো: মাসে অ্যাপয়েন্টমেন্ট")} hint={t("Leave empty for no limit", "সীমা না থাকলে খালি রাখুন")} optional inputMode="numeric" value={s.plans.pro.limit ?? ""} onChange={(e) => setPlan("pro", "limit", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <TextInput label={t("Starter, a month (৳)", "স্টার্টার, এক মাস (৳)")} inputMode="numeric" value={s.plans.starter.month} onChange={(e) => setPlan("starter", "month", e.target.value)} />
          <TextInput label={t("Starter, a year (৳)", "স্টার্টার, এক বছর (৳)")} inputMode="numeric" value={s.plans.starter.year} onChange={(e) => setPlan("starter", "year", e.target.value)} />
          <TextInput label={t("Pro, a month (৳)", "প্রো, এক মাস (৳)")} inputMode="numeric" value={s.plans.pro.month} onChange={(e) => setPlan("pro", "month", e.target.value)} />
          <TextInput label={t("Pro, a year (৳)", "প্রো, এক বছর (৳)")} inputMode="numeric" value={s.plans.pro.year} onChange={(e) => setPlan("pro", "year", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label={t("bKash number doctors pay to", "যে বিকাশ নম্বরে চিকিৎসকেরা পাঠান")} inputMode="tel" value={s.payment_numbers.bkash} onChange={(e) => setS({ ...s, payment_numbers: { ...s.payment_numbers, bkash: e.target.value } })} />
          <TextInput label={t("Nagad number doctors pay to", "যে নগদ নম্বরে চিকিৎসকেরা পাঠান")} inputMode="tel" value={s.payment_numbers.nagad} onChange={(e) => setS({ ...s, payment_numbers: { ...s.payment_numbers, nagad: e.target.value } })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label={t("Support phone", "সাহায্যের ফোন")} inputMode="tel" value={s.support.phone} onChange={(e) => setS({ ...s, support: { ...s.support, phone: e.target.value } })} />
          <TextInput label={t("Support email", "সাহায্যের ইমেইল")} optional type="email" value={s.support.email} onChange={(e) => setS({ ...s, support: { ...s.support, email: e.target.value } })} />
        </div>
      </div>
    </Card>
  );
}
