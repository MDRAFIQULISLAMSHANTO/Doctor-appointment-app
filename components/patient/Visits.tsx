"use client";
// Visits (3.12–3.16, 3.18): what's coming, what was, and one visit on its own.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Lock, Navigation, Phone } from "lucide-react";
import { Alert, Button, ButtonLink, Modal, RadioGroup, StatusBadge, useToast } from "@/components/ds";
import { PATIENT_REASONS } from "@/components/booking/reasons";
import { useLang } from "@/components/i18n/LangProvider";
import { reasonText } from "@/lib/booking/reasons";
import { dateOnly, digits, longDate, minutesOf, relativeDay, taka, time } from "@/lib/i18n";
import type { PortalVisit } from "@/lib/patient/portal";
import { MedicineList, RxFacts } from "./Prescriptions";
import { Back, calledOff, doctorLine, Fact, isLive, say, Section, send, Title, to, visitStatus, type Data } from "./shared";

export const byTime = (a: PortalVisit, b: PortalVisit) => a.date.localeCompare(b.date) || (minutesOf(a.time_slot) || 0) - (minutesOf(b.time_slot) || 0);

/** "For Amena" when the account has more than one person. */
function useWho(data: Data) {
  const { t } = useLang();
  return (v: { patient_id: string }) => {
    const p = data.people.find((x) => x.id === v.patient_id);
    return p && !p.self ? t(`For ${p.name}`, `${p.name}-এর জন্য`) : "";
  };
}

/** What's happening in the line right now, in one sentence. */
function useLine() {
  const { t, lang } = useLang();
  return (v: PortalVisit) => {
    if (v.status === "in-consultation" || (v.status === "checked-in" && v.called)) return t("It's your turn. Please go in.", "আপনার পালা। ভেতরে যান।");
    if (v.last_called !== null) return t(`Last called: serial ${v.last_called}`, `সর্বশেষ ডাকা হয়েছে: সিরিয়াল ${digits(lang, v.last_called)}`);
    return "";
  };
}

export function VisitCard({ v, data, reload }: { v: PortalVisit; data: Data; reload: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const who = useWho(data)(v);
  const line = useLine()(v);
  const [busy, setBusy] = useState(false);
  const s = visitStatus(t, v, data.today);
  const off = calledOff(v, data.today);
  const reason = reasonText(lang, v.cancel_reason);

  async function hide() {
    setBusy(true);
    try {
      await send(`/api/patient/visits/${v.id}`, "PATCH", { hidden: true });
      reload();
    } catch (e) {
      show({ status: "error", title: say(lang, (e as Error).message) });
    } finally {
      setBusy(false);
    }
  }

  const body = (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        {s && <StatusBadge type={s.type} size="sm">{s.label}</StatusBadge>}
        <p className="mt-2 text-label-1 font-semibold text-text-primary">{relativeDay(lang, v.date, data.today)}</p>
        {!off && <p className="text-body-2 text-text-secondary">{t(`Your time is ${v.time_slot}`, `আপনার সময় ${time(lang, v.time_slot)}`)}</p>}
        <p className="mt-1.5 text-body-2 text-text-primary">{off ? `${v.doctor?.name ?? ""}${lang === "bn" ? "।" : "."} ${reason ? reason + (lang === "bn" ? "।" : ".") : ""}` : doctorLine(v.doctor, true)}</p>
        {who && <p className="text-body-2 text-text-primary">{who}</p>}
        {v.moved_from && !off && <p className="text-body-2 text-text-secondary">{t(`Moved from ${longDate(lang, v.moved_from)}`, `${longDate(lang, v.moved_from)} থেকে সরানো`)}</p>}
        {line && <p className="mt-1.5 text-label-3 font-medium text-text-brand" aria-live="polite">{line}</p>}
      </div>
      {!off && v.serial_number !== null && (
        <span className="flex size-16 shrink-0 flex-col items-center justify-center rounded-12 bg-brand-subtle text-text-brand">
          <span className="text-tiny">{t("Serial", "সিরিয়াল")}</span>
          <span className="text-h4 font-semibold leading-none">{digits(lang, v.serial_number)}</span>
        </span>
      )}
    </div>
  );

  if (!off) return <Link href={to("visits", { visit: v.id })} className="block rounded-20 border border-border-tertiary p-4 transition-colors hover:border-border-secondary md:p-5">{body}</Link>;
  return (
    <div className="rounded-20 border border-border-tertiary p-4 md:p-5">
      {body}
      <div className="mt-4 flex flex-wrap gap-2">
        {v.doctor?.bookable && <ButtonLink size="sm" href={`/${v.doctor.slug}/book`}>{t("Book another day", "অন্য দিন বুক করুন")}</ButtonLink>}
        {data.health !== null && <Button size="sm" variant="ghost" loading={busy} onClick={hide}>{t("Remove from list", "তালিকা থেকে সরান")}</Button>}
      </div>
    </div>
  );
}

export function Visits({ data, reload }: { data: Data; reload: () => void }) {
  const { t, lang } = useLang();
  const who = useWho(data);
  const upcoming = data.visits.filter((v) => isLive(v, data.today) || calledOff(v, data.today)).sort(byTime);
  const ids = new Set(upcoming.map((v) => v.id));
  const past = data.visits.filter((v) => !ids.has(v.id)).sort((a, b) => byTime(b, a));
  return (
    <div className="flex flex-col gap-8">
      <Title>{t("Visits", "ভিজিট")}</Title>
      <Section title={t("Upcoming", "সামনে")}>
        {upcoming.length ? (
          <div className="grid gap-3 md:grid-cols-2">{upcoming.map((v) => <VisitCard key={v.id} v={v} data={data} reload={reload} />)}</div>
        ) : (
          <p className="text-body-1 text-text-secondary">{t("No visits booked", "কোনো বুকিং নেই")}</p>
        )}
      </Section>
      <Section title={t("Past visits", "আগের ভিজিট")}>
        {past.length ? (
          <ul>
            {past.map((v) => {
              const s = visitStatus(t, v, data.today);
              return (
                <li key={v.id} className="border-b border-border-tertiary">
                  <Link href={to("visits", { visit: v.id })} className="flex items-center justify-between gap-3 py-3.5 hover:bg-background-hover">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-label-1 font-semibold text-text-primary">{dateOnly(lang, v.date)}{s && <StatusBadge type={s.type} size="sm">{s.label}</StatusBadge>}</span>
                      <span className="block text-body-2 text-text-secondary">{doctorLine(v.doctor)}</span>
                      {who(v) && <span className="block text-body-2 text-text-primary">{who(v)}</span>}
                      {v.by_chamber && <span className="block text-body-2 text-text-secondary">{t("Added by the chamber", "চেম্বার যোগ করেছে")}</span>}
                    </span>
                    <ChevronRight size={20} className="shrink-0 text-icon-secondary" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-body-1 text-text-secondary">{t("No past visits yet", "আগের কোনো ভিজিট নেই")}</p>
        )}
        {data.canAdd && (
          <p className="mt-5 text-body-2 text-text-secondary">
            {t("Missing a visit?", "কোনো ভিজিট নেই?")}{" "}
            <Link href={to("family", { add: "1" })} className="font-medium text-text-brand underline">{t("Add it with the code on your prescription", "প্রেসক্রিপশনের কোড দিয়ে যোগ করুন")}</Link>
          </p>
        )}
      </Section>
    </div>
  );
}

export function VisitPage({ data, id, reload }: { data: Data; id: string; reload: () => void }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const { show } = useToast();
  const line = useLine();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const v = data.visits.find((x) => x.id === id);

  if (!v) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center py-12 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-background-tertiary text-icon-secondary" aria-hidden><Lock size={20} /></span>
        <h1 className="mt-5 text-h5 font-semibold text-text-primary">{t("You can't open this visit", "এই ভিজিট খোলা যাচ্ছে না")}</h1>
        <p className="mt-2 text-body-2 text-text-secondary">{t("It isn't in your account. You can add it with the code on the prescription.", "এটি আপনার অ্যাকাউন্টে নেই। প্রেসক্রিপশনের কোড দিয়ে যোগ করতে পারেন।")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {data.canAdd && <ButtonLink variant="secondary" href={to("family", { add: "1" })}>{t("Add a record", "রেকর্ড যোগ করুন")}</ButtonLink>}
          <ButtonLink href={to("visits")}>{t("Go to my visits", "আমার ভিজিটে যান")}</ButtonLink>
        </div>
      </div>
    );
  }

  const d = v.doctor;
  const person = data.people.find((p) => p.id === v.patient_id);
  const s = visitStatus(t, v, data.today);
  const live = isLive(v, data.today);
  const rx = data.prescriptions.find((r) => r.appointment_id === v.id);
  const online = v.visit_type === "online";
  const where = [d?.chamber, d?.address].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
  const follow = !live && d ? data.visits.filter((x) => isLive(x, data.today) && x.doctor?.id === d.id && x.patient_id === v.patient_id).sort(byTime)[0] : undefined;
  const tel = d?.phone?.replace(/[^\d+]/g, "");

  async function cancel() {
    setBusy(true);
    setErr("");
    try {
      await send(`/api/patient/visits/${id}`, "DELETE", { reason: reason ?? "other", lang });
      show({ status: "success", title: t("Booking cancelled", "বুকিং বাতিল হয়েছে") });
      reload();
      router.replace(to("visits"));
    } catch (e) {
      setErr(say(lang, (e as Error).message));
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-7">
      <div>
        <Back href={to("visits")}>{t("Visits", "ভিজিট")}</Back>
        <div className="mt-2">{s && <StatusBadge type={s.type}>{s.label}</StatusBadge>}</div>
        <h1 className="mt-2 text-h3 font-semibold text-text-primary md:text-h2">{live ? relativeDay(lang, v.date, data.today) : dateOnly(lang, v.date)}</h1>
        <p className="mt-1 text-body-1 text-text-secondary">{doctorLine(d)}{!live && d?.chamber && <><br />{d.chamber}</>}</p>
      </div>

      {v.status === "cancelled" && (
        <Alert
          status="information"
          title={v.cancelled_by === "chamber" ? t("The chamber cancelled this booking", "চেম্বার এই বুকিং বাতিল করেছে") : t("This booking was cancelled", "বুকিংটি বাতিল হয়েছে")}
          description={reasonText(lang, v.cancel_reason) || undefined}
          action={d?.bookable ? <ButtonLink size="xs" variant="secondary" href={`/${d.slug}/book`}>{t("Book another day", "অন্য দিন বুক করুন")}</ButtonLink> : undefined}
        />
      )}

      {live && (
        <>
          <div className="flex items-center gap-5 rounded-16 bg-brand-subtle px-5 py-4">
            <div className="text-text-brand">
              <p className="text-body-3">{t("Your serial", "আপনার সিরিয়াল")}</p>
              <p className="text-h2 font-semibold leading-none">{v.serial_number === null ? "–" : digits(lang, v.serial_number)}</p>
            </div>
            <span className="h-12 w-px bg-border-secondary" aria-hidden />
            <div aria-live="polite">
              {line(v) && <p className="text-label-1 font-semibold text-text-primary">{line(v)}</p>}
              <p className="text-body-2 text-text-secondary">{t(`Your time is ${v.time_slot}`, `আপনার সময় ${time(lang, v.time_slot)}`)}</p>
            </div>
          </div>
          {!v.called && v.ahead !== null && (
            <p className="text-body-1 text-text-primary">
              {v.ahead === 0 ? t("You're next. Stay near the doctor's room.", "এরপর আপনার পালা। চিকিৎসকের রুমের কাছে থাকুন।") : t(`${v.ahead} waiting before you.`, `আপনার আগে ${digits(lang, v.ahead)} জন অপেক্ষায় আছেন।`)}
            </p>
          )}
          {v.moved_from && <p className="text-body-2 text-text-secondary">{t(`Moved from ${longDate(lang, v.moved_from)}.`, `${longDate(lang, v.moved_from)} থেকে সরানো হয়েছে।`)}</p>}

          <dl>
            {person && <Fact label={t("Patient", "রোগী")}>{person.name}</Fact>}
            {v.service && <Fact label={t("Service", "সেবা")}>{v.service}</Fact>}
            {v.fee !== null && <Fact label={t("Fee", "ফি")}>{taka(lang, v.fee, { free: true })}{!online && v.fee > 0 ? t(", pay at the chamber", ", চেম্বারে দেবেন") : ""}</Fact>}
            {!online && where && <Fact last label={t("Where", "কোথায়")}>{where}{d?.landmark ? `\n${d.landmark}` : ""}</Fact>}
            {online && <Fact last label={t("Where", "কোথায়")}>{t("Video visit. The doctor contacts you at your time.", "ভিডিও ভিজিট। আপনার সময়ে চিকিৎসক যোগাযোগ করবেন।")}</Fact>}
          </dl>
          <div className="flex flex-wrap gap-2">
            {online && v.token && <ButtonLink size="sm" href={`/b/${v.token}`}>{t("Open the video visit", "ভিডিও ভিজিট খুলুন")}</ButtonLink>}
            {!online && where && <ButtonLink variant="secondary" size="sm" target="_blank" rel="noreferrer" href={d?.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`} leftIcon={<Navigation size={16} aria-hidden />}>{t("Get directions", "পথ দেখুন")}</ButtonLink>}
            {tel && <ButtonLink variant="secondary" size="sm" href={`tel:${tel}`} leftIcon={<Phone size={16} aria-hidden />}>{t("Call chamber", "চেম্বারে ফোন")}</ButtonLink>}
          </div>

          <Section title={t("Can't come?", "আসতে পারবেন না?")}>
            {v.status === "scheduled" ? (
              <>
                <p className="text-body-2 text-text-secondary">{t("You can change this until 1 hour before your time.", "সময়ের ১ ঘণ্টা আগে পর্যন্ত বদলাতে পারবেন।")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {v.token && <ButtonLink variant="secondary" href={`/b/${v.token}/move`}>{t("Move booking", "সময় বদলান")}</ButtonLink>}
                  <Button variant="ghost" onClick={() => { setErr(""); setAsking(true); }}>{t("Cancel booking", "বুকিং বাতিল")}</Button>
                </div>
              </>
            ) : (
              <p className="text-body-2 text-text-secondary">{t("You've checked in. Tell the front desk if you need to leave.", "আপনি পৌঁছেছেন। চলে যেতে হলে ফ্রন্ট ডেস্কে জানান।")}</p>
            )}
          </Section>
        </>
      )}

      {!live && v.status !== "cancelled" && (
        <>
          {rx && <ButtonLink className="w-full md:w-fit" href={to("visits", { visit: v.id, rx: rx.id })}>{t("View prescription", "প্রেসক্রিপশন দেখুন")}</ButtonLink>}
          {follow && (
            <div className="rounded-16 border border-border-tertiary p-4">
              <p className="text-body-3 text-text-secondary">{t("Follow-up", "ফলোআপ")}</p>
              <p className="text-label-1 font-semibold text-text-primary">{relativeDay(lang, follow.date, data.today)}</p>
              <p className="text-body-2 text-text-secondary">{t(`You're booked for ${follow.time_slot}, serial ${follow.serial_number ?? "–"}.`, `${time(lang, follow.time_slot)}, সিরিয়াল ${digits(lang, follow.serial_number ?? "–")} বুক করা আছে।`)}</p>
              <ButtonLink className="mt-3" size="sm" variant="secondary" href={to("visits", { visit: follow.id })}>{t("Manage booking", "বুকিং দেখুন")}</ButtonLink>
            </div>
          )}
          {rx ? (
            <>
              {rx.medicines.length > 0 && <MedicineList rx={rx} />}
              <Section title={t("About the visit", "ভিজিটের তথ্য")}><RxFacts rx={rx} /></Section>
            </>
          ) : (
            <p className="text-body-1 text-text-secondary">{v.status === "checked-out" ? t("No prescription was saved for this visit.", "এই ভিজিটের কোনো প্রেসক্রিপশন রাখা হয়নি।") : t("Nothing was recorded for this day.", "এই দিনের কোনো তথ্য রাখা হয়নি।")}</p>
          )}
          {d?.bookable && !follow && <ButtonLink className="w-fit" variant="secondary" href={`/${d.slug}/book`}>{t("Book again", "আবার বুক করুন")}</ButtonLink>}
        </>
      )}

      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        type="destructive"
        size="md"
        title={t("Cancel this booking?", "বুকিং বাতিল করবেন?")}
        description={t(`${longDate(lang, v.date)} at ${v.time_slot}. The time goes to someone else.`, `${longDate(lang, v.date)}, ${time(lang, v.time_slot)}। সময়টি অন্য কেউ পাবেন।`)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>{t("Keep booking", "বুকিং রাখুন")}</Button>
            <Button variant="destructive" loading={busy} onClick={cancel}>{t("Cancel booking", "বুকিং বাতিল")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RadioGroup name="why" legend={t("Why are you cancelling? (Optional)", "কেন বাতিল করছেন? (ঐচ্ছিক)")} options={PATIENT_REASONS.map((r) => ({ value: r.value, label: t(r.en, r.bn) }))} value={reason} onChange={setReason} />
          {err && <Alert status="error" title={err} live="assertive" />}
        </div>
      </Modal>
    </div>
  );
}
