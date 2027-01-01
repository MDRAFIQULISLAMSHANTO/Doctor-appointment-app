"use client";
// The booking ticket (Patient journey 4.17–4.20) and what can be done with
// it: move, cancel, add to calendar, call, directions (5.1–5.10).
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, Navigation, Phone } from "lucide-react";
import { Alert, Badge, Button, ButtonLink, Modal, RadioGroup, TextArea, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import type { Ticket as TicketData } from "@/lib/booking/manage";
import { reasonText } from "@/lib/booking/reasons";
import type { PublicDoctor } from "@/lib/booking/public";
import { PATIENT_REASONS } from "./reasons";
import { clock } from "@/components/offline/clock";
import { ageSexLabel, digits, longDate, phoneText, taka, time } from "@/lib/i18n";

export function Ticket({ token, ticket: k, doctor, fresh, moved, smsOn, serving, silentSince, signedIn, videoReady }: {
  token: string; ticket: TicketData; doctor: PublicDoctor; fresh: boolean; moved: boolean; smsOn: boolean; serving: number | null; silentSince: string | null; signedIn: boolean; videoReady: boolean;
}) {
  const { t, lang } = useLang();
  const why = reasonText(lang, k.cancelReason);
  const router = useRouter();
  const toast = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const where = [doctor.chamber, doctor.address].filter(Boolean).join(", ");
  const live = k.state === "upcoming" || k.state === "today";
  const videoOn = videoReady && !!k.video_room;
  const pay = k.online && doctor.online_pay;

  async function cancel() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/b/${token}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: reason ?? "other", note, lang }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.error || t("Couldn't cancel it. Try again.", "বাতিল করা যায়নি। আবার চেষ্টা করুন।")); return; }
      setCancelOpen(false);
      toast.show({ status: "success", title: t("Booking cancelled", "বুকিং বাতিল হয়েছে") });
      router.replace(`/b/${token}`);
      router.refresh();
    } catch {
      setErr(t("Check your internet and try again.", "ইন্টারনেট দেখে আবার চেষ্টা করুন।"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-6 md:pt-10">
      {k.state === "cancelled" ? (
        <section>
          <Badge color="red">{t("Cancelled", "বাতিল")}</Badge>
          <h1 className="mt-3 text-h1 font-semibold text-text-primary">{t("This booking is cancelled", "এই বুকিং বাতিল হয়েছে")}</h1>
          <p className="mt-2 text-body-1 text-text-secondary">
            {k.cancelledBy === "chamber"
              ? t(`The chamber cancelled your visit on ${longDate(lang, k.date)}.${why ? ` ${why}.` : ""} You don't pay anything.`, `চেম্বার ${longDate(lang, k.date)} তারিখের ভিজিট বাতিল করেছে।${why ? ` ${why}।` : ""} আপনাকে কিছু দিতে হবে না।`)
              : t(`Your visit on ${longDate(lang, k.date)} at ${k.time} is cancelled. The time is free for someone else now.`, `${longDate(lang, k.date)} ${time(lang, k.time)}-এর ভিজিট বাতিল হয়েছে। সময়টি এখন অন্য কেউ নিতে পারবেন।`)}
          </p>
          <ButtonLink href={`/${doctor.slug}/book`} className="mt-6">{t("Book another time", "অন্য সময় বুক করুন")}</ButtonLink>
        </section>
      ) : (
        <>
          <section className="text-center">
            {fresh || moved ? (
              <>
                <span className="rise mx-auto grid size-12 place-items-center rounded-full bg-status-success-lighter text-status-success-base" aria-hidden><Check size={24} /></span>
                <p className="rise mt-4 text-body-1 text-text-secondary" style={{ "--i": 1 } as React.CSSProperties}>{moved ? t("Moved. Your new serial number is", "সময় বদলানো হয়েছে। নতুন সিরিয়াল নম্বর") : t("Booked. Your serial number is", "বুক হয়েছে। আপনার সিরিয়াল নম্বর")}</p>
              </>
            ) : (
              <p className="text-body-1 text-text-secondary">
                {k.state === "done" ? t("Visit done. Your serial was", "ভিজিট শেষ। আপনার সিরিয়াল ছিল") : k.state === "missed" || k.state === "past" ? t("This visit has passed. Your serial was", "এই ভিজিটের সময় পেরিয়ে গেছে। সিরিয়াল ছিল") : t("Your serial number", "আপনার সিরিয়াল নম্বর")}
              </p>
            )}
            <p className="rise mt-1 text-[88px] font-semibold leading-none tracking-tight text-text-brand" style={{ "--i": 2 } as React.CSSProperties}>{digits(lang, k.serial)}</p>
            <p className="rise mt-4 text-h4 font-semibold text-text-primary" style={{ "--i": 3 } as React.CSSProperties}>
              {k.online ? t(`Video visit at ${k.time}`, `${time(lang, k.time)}-এ ভিডিও ভিজিট`) : t(`Come at ${k.time}`, `${time(lang, k.time)}-এ আসুন`)}
            </p>
            <p className="mt-1 text-body-1 text-text-secondary">{longDate(lang, k.date)}{k.online ? "" : `, ${doctor.chamber ?? doctor.name}`}</p>
            {(fresh || moved) && (
              <p className="mt-3 text-body-2 text-text-secondary">
                {smsOn && k.patient.phone ? t(`We also sent this by SMS to ${phoneText(k.patient.phone)}.`, `এটি ${phoneText(k.patient.phone)} নম্বরে এসএমএসেও পাঠানো হয়েছে।`) : t("Keep this page. Its link is your booking.", "এই পেজটি রেখে দিন। এর লিংকই আপনার বুকিং।")}
              </p>
            )}
          </section>

          {k.state === "today" && (
            <div className="mt-6 rounded-16 bg-background-secondary px-4 py-3 text-center text-body-2 text-text-primary" aria-live="polite">
              {serving
                ? <><span className="live-dot mr-2 inline-block size-2 rounded-full bg-status-success-base align-middle" aria-hidden />{t(`Now seeing serial ${serving}.`, `এখন সিরিয়াল ${digits(lang, serving)} দেখা হচ্ছে।`)}</>
                : t("You'll see here who is being called once the doctor starts.", "চিকিৎসক দেখা শুরু করলে কোন সিরিয়াল চলছে এখানে দেখা যাবে।")}
              {silentSince && <p className="mt-1 text-body-3 text-text-secondary">{t(`Last update from the chamber: ${clock(lang, silentSince)}. Their internet is down, so come at your time.`, `চেম্বারের শেষ খবর: ${clock(lang, silentSince)}। তাঁদের ইন্টারনেট নেই, তাই আপনার সময়েই আসুন।`)}</p>}
            </div>
          )}
          {k.state === "upcoming" && !k.online && (
            <p className="mt-6 text-center text-body-2 text-text-secondary">{t("On the day, you'll see who is being called here.", "ভিজিটের দিন এখানে দেখা যাবে কোন সিরিয়াল চলছে।")}</p>
          )}

          {k.online && live && (
            <Alert
              className="mt-6"
              status="information"
              title={t("You don't need an app", "কোনো অ্যাপ লাগবে না")}
              description={t(`${videoOn ? "Open the video page a few minutes before your time. " : "The doctor calls you on video at your time. "}If video doesn't work, the doctor phones you on ${phoneText(k.patient.phone)}.`, `${videoOn ? "সময়ের কয়েক মিনিট আগে ভিডিও পেজটি খুলুন।" : "আপনার সময়ে চিকিৎসক ভিডিও কল করবেন।"} ভিডিও না চললে ${phoneText(k.patient.phone)} নম্বরে ফোন করবেন।`)}
              action={videoOn ? <ButtonLink size="sm" href={`/v/${k.video_room}`}>{k.state === "today" ? t("Join the video visit", "ভিডিও ভিজিটে যোগ দিন") : t("Check your camera and sound", "ক্যামেরা ও শব্দ দেখে নিন")}</ButtonLink> : undefined}
            />
          )}

          {live && (
            <div className="mt-6 grid grid-cols-3 gap-2">
              {!k.online && where && <a href={doctor.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`} target="_blank" rel="noreferrer" className={ACTION}><Navigation size={20} aria-hidden />{t("Directions", "পথ দেখুন")}</a>}
              {doctor.phone && <a href={`tel:${doctor.phone.replace(/[^\d+]/g, "")}`} className={ACTION}><Phone size={20} aria-hidden />{t("Call chamber", "চেম্বারে ফোন")}</a>}
              <a href={`/b/${token}/calendar`} className={ACTION}><CalendarPlus size={20} aria-hidden />{t("Add to calendar", "ক্যালেন্ডারে রাখুন")}</a>
            </div>
          )}

          <dl className="mt-8">
            <Row label={t("Patient", "রোগী")} value={[k.patient.name, ageSexLabel(lang, k.patient.age, k.patient.sex)].filter(Boolean).join(", ")} />
            {k.service && <Row label={t("Visit for", "ভিজিট")} value={k.service} />}
            {k.fee !== null && (
              <Row
                label={t("Fee", "ফি")}
                value={pay
                  ? t(`${taka(lang, k.fee, { free: true })}. Send it by ${doctor.online_pay!.method === "nagad" ? "Nagad" : "bKash"} to ${phoneText(doctor.online_pay!.number)} before your time.`, `${taka(lang, k.fee, { free: true })}। সময়ের আগে ${doctor.online_pay!.method === "nagad" ? "নগদ" : "বিকাশ"}-এ ${phoneText(doctor.online_pay!.number)} নম্বরে পাঠান।`)
                  : t(`${taka(lang, k.fee, { free: true })}, pay at the chamber`, `${taka(lang, k.fee, { free: true })}, চেম্বারে দেবেন`)}
              />
            )}
            <Row label={t("Doctor", "চিকিৎসক")} value={[doctor.name, doctor.specialty].join(", ")} />
            {!k.online && where && <Row label={t("Chamber", "চেম্বার")} value={[where, doctor.landmark].filter(Boolean).join(". ")} />}
          </dl>

          {live && (
            <section className="mt-8 rounded-20 border border-border-tertiary p-5">
              <h2 className="text-h5 font-semibold text-text-primary">{t("Can't come?", "আসতে পারবেন না?")}</h2>
              {k.canChange ? (
                <>
                  <p className="mt-1 text-body-2 text-text-secondary">
                    {t("You can change this until 1 hour before your time.", "সময়ের ১ ঘণ্টা আগে পর্যন্ত বদলাতে পারবেন।")}
                    {k.canMove && k.movesLeft < 2 ? t(" You can move it once more.", " আর একবার সরাতে পারবেন।") : ""}
                    {!k.canMove ? t(" It has been moved twice, so call the chamber to move it again.", " এটি দুবার সরানো হয়েছে, আবার সরাতে চেম্বারে ফোন করুন।") : ""}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {k.canMove && <ButtonLink href={`/b/${token}/move`} variant="secondary">{t("Move booking", "সময় বদলান")}</ButtonLink>}
                    <Button variant="secondary" onClick={() => { setErr(null); setCancelOpen(true); }}>{t("Cancel booking", "বুকিং বাতিল")}</Button>
                  </div>
                </>
              ) : (
                <p className="mt-1 text-body-2 text-text-secondary">
                  {doctor.phone
                    ? t(`It's less than 1 hour to your time. Call the chamber on ${phoneText(doctor.phone)} to change it.`, `আপনার সময়ের ১ ঘণ্টারও কম বাকি। বদলাতে চেম্বারে ${phoneText(doctor.phone)} নম্বরে ফোন করুন।`)
                    : t("It's less than 1 hour to your time. Call the chamber to change it.", "আপনার সময়ের ১ ঘণ্টারও কম বাকি। বদলাতে চেম্বারে ফোন করুন।")}
                </p>
              )}
            </section>
          )}

          {k.guest && !signedIn && (
            <section className="mt-4 rounded-20 bg-background-secondary p-5">
              <h2 className="text-h6 font-semibold text-text-primary">{t("Keep all your visits in one place", "সব ভিজিট এক জায়গায় রাখুন")}</h2>
              <p className="mt-1 text-body-2 text-text-secondary">{t("Make an account with this phone number to see your bookings and prescriptions next time.", "এই ফোন নম্বরে অ্যাকাউন্ট খুলুন, পরের বার বুকিং ও প্রেসক্রিপশন দেখতে পাবেন।")}</p>
              <ButtonLink href="/patient/register" variant="secondary" size="sm" className="mt-3">{t("Make an account", "অ্যাকাউন্ট খুলুন")}</ButtonLink>
            </section>
          )}

          <div className="mt-6 text-center">
            <Link href={`/${doctor.slug}/book`} className="inline-flex h-11 items-center text-label-3 font-medium text-text-brand hover:underline">{t("Book another visit", "আরেকটি ভিজিট বুক করুন")}</Link>
          </div>
        </>
      )}

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        type="destructive"
        title={t("Cancel this booking?", "বুকিং বাতিল করবেন?")}
        description={t(`Serial ${k.serial}, ${longDate(lang, k.date)} at ${k.time}. The time goes to someone else.`, `সিরিয়াল ${digits(lang, k.serial)}, ${longDate(lang, k.date)} ${time(lang, k.time)}। সময়টি অন্য কেউ পাবেন।`)}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>{t("Keep booking", "বুকিং রাখুন")}</Button>
            <Button variant="destructive" loading={busy} onClick={cancel}>{t("Cancel booking", "বুকিং বাতিল")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RadioGroup name="cancel-reason" legend={t("Why are you cancelling? (Optional)", "কেন বাতিল করছেন? (ঐচ্ছিক)")} options={PATIENT_REASONS.map((r) => ({ value: r.value, label: t(r.en, r.bn) }))} value={reason} onChange={setReason} />
          {reason === "other" && <TextArea label={t("Tell the chamber", "চেম্বারকে জানান")} optional value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} rows={2} />}
          {err && <Alert status="error" title={err} live="assertive" />}
        </div>
      </Modal>
    </main>
  );
}

const ACTION = "flex min-h-16 flex-col items-center justify-center gap-1 rounded-16 border border-border-tertiary px-2 py-2 text-center text-body-3 font-medium text-text-primary transition-colors hover:border-brand-base hover:text-text-brand";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border-tertiary py-3 sm:flex-row sm:justify-between sm:gap-6">
      <dt className="text-body-2 text-text-secondary">{label}</dt>
      <dd className="text-body-1 text-text-primary sm:max-w-[60%] sm:text-right">{value}</dd>
    </div>
  );
}
