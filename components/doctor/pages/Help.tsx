"use client";
// Help: call or WhatsApp BookMyDoc, ask for a setup call at a time that suits,
// and short answers to what doctors ask most.
import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { Badge, Banner, Button, Card, SegmentedControl, Select, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { dayMonth, pick, weekday, type Lang } from "@/lib/i18n";

type Call = { id: string; phone: string; slot_label: string; slot_start: string | null; status: "requested" | "done" | "cancelled"; created_at: string };
type Data = { full: boolean; support: { phone: string; email: string }; calls: Call[]; phone: string };

const WINDOWS = [
  { value: "morning", label: "10 AM – 1 PM", bn: "সকাল ১০–১টা" },
  { value: "afternoon", label: "3 PM – 6 PM", bn: "বিকাল ৩–৬টা" },
  { value: "evening", label: "7 PM – 9 PM", bn: "রাত ৭–৯টা" },
];

const QUESTIONS: { q: string; a: string; bq: string; ba: string }[] = [
  { q: "How do patients book me?", bq: "রোগীরা আমাকে কীভাবে বুক করেন?", ba: "আপনার পেজের লিংক দিন, অথবা “আজ” থেকে QR পোস্টার প্রিন্ট করুন। রোগী দিন ও সময় বেছে নেন, আর বুকিং সঙ্গে সঙ্গে “বুকিং”-এ দেখা যায়।", a: "Share your page link, or print the QR poster from Today. Patients pick a day and time, and the booking shows in Bookings straight away." },
  { q: "What happens when I take days off?", bq: "ছুটি নিলে কী হয়?", ba: "সেটিংস → ছুটির দিন-এ যোগ করুন। ওই দিনের বুকিং বাতিল হয়, আর প্রতিটি রোগী বুকিং পেজে আপনার কারণ ও নতুন দিন বাছার বোতাম দেখেন।", a: "Add them in Settings → Days off. Bookings on those days are cancelled, and each patient sees your reason on their booking page with a button to choose a new day." },
  { q: "What counts toward my plan's limit?", bq: "প্ল্যানের সীমায় কী কী গোনা হয়?", ba: "মাসের সব অ্যাপয়েন্টমেন্ট: অনলাইন, ফোন ও সরাসরি আসা। সীমায় পৌঁছালে মাসের বাকি দিন শুধু নতুন অনলাইন বুকিং বন্ধ থাকে। আপনি ও সহকারী তখনও রোগী যোগ করতে পারবেন।", a: "Every appointment in the month: online, phone and walk-in. At the limit only new online bookings stop for the rest of the month. You and your assistant can still add patients." },
  { q: "How do I pay for a plan?", bq: "প্ল্যানের টাকা কীভাবে দেব?", ba: "প্ল্যান খুলে একটি বেছে নিন, দেখানো নম্বরে bKash বা Nagad-এ Send Money করুন, তারপর Transaction ID লিখুন। আমরা পেমেন্ট পেলেই প্ল্যান শুরু হয়।", a: "Open Plan, choose a plan, Send Money by bKash or Nagad to the number shown, then type the transaction ID. Your plan starts as soon as we find the payment." },
  { q: "What can my assistant see?", bq: "আমার সহকারী কী দেখতে পান?", ba: "দিনের তালিকা, উপস্থিতি, পেমেন্ট ও সরাসরি আসা রোগী। প্রেসক্রিপশন, নোট বা রোগীর আগের রেকর্ড নয়।", a: "The day's list, check-in, payments and walk-ins. Not prescriptions, notes or patient history." },
  { q: "Can I change my page?", bq: "আমার পেজ কি বদলাতে পারি?", ba: "হ্যাঁ। “আমার পেজ”-এ ছবি, চেম্বার, ফোন নম্বর, ফি, রং ও নিজের অংশ আছে। রাখলেই পেজে বদল দেখা যায়।", a: "Yes. My page has your photo, chambers, phone numbers, fees, colours and your own sections. Changes show on your page as soon as you save." },
];

const waLink = (phone: string) => `https://wa.me/88${phone.replace(/\D/g, "").replace(/^88/, "")}`;

function nextDays(n: number, lang: Lang) {
  const out: { value: string; label: string }[] = [];
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" });
  for (let i = 0; i < n; i++) {
    const d = iso.format(new Date(Date.now() + i * 86_400_000));
    out.push({ value: d, label: `${i === 0 ? pick(lang, "Today", "আজ") : i === 1 ? pick(lang, "Tomorrow", "আগামীকাল") : weekday(lang, d)}, ${dayMonth(lang, d)}` });
  }
  return out;
}

export function Help() {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [phone, setPhone] = useState("");
  const days = useMemo(() => nextDays(8, lang), [lang]);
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
    if (!r.ok) { show({ status: "error", title: j.error || t("Couldn't send. Try again.", "পাঠানো যায়নি। আবার চেষ্টা করুন।") }); return; }
    show({ status: "success", title: t("Call requested", "কল চাওয়া হয়েছে"), description: t("We'll ring you at the time you chose.", "আপনার বেছে নেওয়া সময়ে আমরা ফোন করব।") });
    load();
  }

  async function cancel(id: string) {
    const r = await fetch(`/api/doctor/help?id=${id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) show({ status: "error", title: j.error || t("Couldn't cancel. Try again.", "বাতিল করা যায়নি। আবার চেষ্টা করুন।") });
    load();
  }

  const support = data?.support.phone ?? "";
  const open = data?.calls.filter((c) => c.status === "requested") ?? [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">{t("Help", "সাহায্য")}</h1>
        <p className="mt-1 text-body-2 text-text-secondary">{t("Talk to a person at BookMyDoc, or ask us to call you and set things up together.", "BookMyDoc-এর কারও সাথে কথা বলুন, অথবা আমাদের কল করতে বলুন, একসাথে সব সাজিয়ে নিই।")}</p>
      </div>

      <Card title={t("Talk to us", "আমাদের সাথে কথা বলুন")}>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {support ? (
            <>
              <a href={`tel:${support}`} className="btn btn-md btn-primary"><Phone size={18} aria-hidden /> {t("Call", "কল করুন")} {support}</a>
              <a href={waLink(support)} target="_blank" rel="noreferrer" className="btn btn-md btn-secondary"><MessageCircle size={18} aria-hidden /> WhatsApp</a>
            </>
          ) : (
            <div className="h-12 w-64 animate-pulse rounded-12 bg-background-tertiary" />
          )}
          {data?.support.email && <a href={`mailto:${data.support.email}`} className="text-label-3 text-text-brand hover:underline">{data.support.email}</a>}
        </div>
      </Card>

      <Card title={t("Ask for a setup call", "সেটআপ কল চান")} description={t("Someone from BookMyDoc calls you, and you set up your hours, fees and page together. It takes about 20 minutes.", "BookMyDoc থেকে একজন কল করবেন, একসাথে সময়, ফি ও পেজ সাজাবেন। প্রায় ২০ মিনিট লাগে।")}>
        <div className="mt-4 flex flex-col gap-4">
          {data && !data.full && <Banner status="information" title={t("Setup calls open after the database update", "ডাটাবেস আপডেটের পর সেটআপ কল চাওয়া যাবে")} description={t("Call or WhatsApp us meanwhile.", "ততদিন কল বা WhatsApp করুন।")} />}
          {open.length > 0 && (
            <ul className="flex flex-col gap-2">
              {open.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-12 bg-background-secondary px-4 py-3">
                  <div>
                    <p className="text-label-2 font-medium text-text-primary">{c.slot_label}</p>
                    <p className="text-body-3 text-text-secondary">{t(`We'll call ${c.phone}`, `আমরা ${c.phone} নম্বরে কল করব`)}</p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => cancel(c.id)}>{t("Cancel", "বাতিল")}</Button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label={t("Phone to call", "যে নম্বরে কল করব")} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
            <Select label={t("Day", "দিন")} value={date} onChange={(e) => setDate(e.target.value)} options={days} />
          </div>
          <SegmentedControl label={t("Time", "সময়")} value={win} onChange={setWin} segments={WINDOWS.map((w) => ({ value: w.value, label: lang === "bn" ? w.bn : w.label }))} fullWidth />
          <div>
            <Button loading={sending} disabled={!data?.full || open.length >= 2} onClick={ask}>{t("Ask for a call", "কল চান")}</Button>
          </div>
        </div>
      </Card>

      <Card title={t("Common questions", "সাধারণ প্রশ্ন")}>
        <div className="mt-2 divide-y divide-border-tertiary">
          {QUESTIONS.map((x) => (
            <details key={x.q} className="group py-3">
              <summary className="cursor-pointer list-none text-label-2 font-medium text-text-primary marker:hidden">
                <span className="flex items-center justify-between gap-3">{lang === "bn" ? x.bq : x.q}<span aria-hidden className="text-text-tertiary transition-transform group-open:rotate-45">+</span></span>
              </summary>
              <p className="mt-2 text-body-2 text-text-secondary">{lang === "bn" ? x.ba : x.a}</p>
            </details>
          ))}
        </div>
      </Card>

      {data && data.calls.some((c) => c.status !== "requested") && (
        <Card title={t("Earlier calls", "আগের কল")}>
          <ul className="mt-3 flex flex-col gap-2">
            {data.calls.filter((c) => c.status !== "requested").map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 text-body-2 text-text-secondary">
                {c.slot_label}
                {c.status === "done" ? <Badge color="green" size="sm">{t("Done", "হয়েছে")}</Badge> : <Badge color="gray" size="sm">{t("Cancelled", "বাতিল")}</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
