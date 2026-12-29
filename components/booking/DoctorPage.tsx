// A doctor's public page: the one link a doctor puts on their prescription
// pad, signboard and Facebook page. Built as a template every doctor fills in
// from "My page": photo, chamber, hours, fees, phones, training and their own
// sections, in the colour they choose.
//
// The page answers, in order, what a patient here wants to know: is this the
// right doctor, are they sitting today, when can I come, what does it cost,
// and where is it. Booking is never more than a thumb away.
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Clock, GraduationCap, IdCard, Languages, Mail, MapPin, Megaphone, MessageCircle, Navigation, Phone } from "lucide-react";
import { Tag } from "@/components/ds";
import { PublicFrame, type Viewer } from "@/components/public/PublicFrame";
import { hoursLines } from "@/lib/booking/hours";
import type { PublicDoctor } from "@/lib/booking/public";
import type { LiveStatus } from "@/lib/booking/status";
import type { DayAvailability, DaySchedule } from "@/lib/booking/slots";
import { cx } from "@/lib/cx";
import { digits, longDate, phoneText, pick, time, type Lang } from "@/lib/i18n";
import { initialsOf } from "@/lib/page";
import { MapReveal, MobileBookBar, QuickBook, ReadMore, ShareButton } from "./page-parts";
import { ReportPage } from "./ReportPage";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const tel = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;
const wa = (p: string) => `https://wa.me/${p.replace(/\D/g, "").replace(/^0(?=1)/, "880")}`;
const mapsLink = (q: string, own?: string | null) => own || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const rise = (i: number) => ({ "--i": i }) as CSSProperties;

type Props = {
  lang: Lang;
  doctor: PublicDoctor;
  week: Record<string, DaySchedule>;
  days: DayAvailability[];
  today: string;
  status: LiveStatus;
  viewer: Viewer;
  owner: boolean;
  paused: boolean;
  unpublished?: boolean;
};

export function DoctorPage({ lang, doctor, week, days, today, status, viewer, owner, paused, unpublished }: Props) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const where = [doctor.chamber, doctor.address].filter(Boolean).join(", ");
  const lines = hoursLines(lang, week);
  const todayKey = WEEKDAY[new Date(today + "T00:00:00Z").getUTCDay()];
  const phones = [
    ...(doctor.phone ? [{ id: "chamber", label: t("Chamber", "চেম্বার"), phone: doctor.phone, whatsapp: false }] : []),
    ...doctor.contacts.filter((c) => c.phone !== doctor.phone),
  ];
  const facts = [
    doctor.bmdc_no && { icon: <IdCard size={16} aria-hidden />, text: t(`BMDC reg. ${doctor.bmdc_no}`, `বিএমডিসি রেজি. ${doctor.bmdc_no}`) },
    doctor.experience_years && { icon: <Clock size={16} aria-hidden />, text: t(`${doctor.experience_years} years practising`, `${digits(lang, doctor.experience_years)} বছরের অভিজ্ঞতা`) },
    doctor.languages.length > 0 && { icon: <Languages size={16} aria-hidden />, text: t(`Speaks ${doctor.languages.join(", ")}`, `ভাষা: ${doctor.languages.join(", ")}`) },
  ].filter(Boolean) as { icon: ReactNode; text: string }[];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Physician",
    name: doctor.name,
    medicalSpecialty: doctor.specialty,
    ...(doctor.photo_url ? { image: doctor.photo_url } : {}),
    ...(doctor.phone ? { telephone: doctor.phone } : {}),
    ...(where ? { address: { "@type": "PostalAddress", streetAddress: where, addressCountry: "BD" } } : {}),
  };

  return (
    <PublicFrame lang={lang} viewer={viewer} next={`/${doctor.slug}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {owner && (
        <div className="bg-background-dark-strong px-4 py-2.5 text-center text-body-2 text-text-inverted">
          {unpublished
            ? t("Only you can see this page. Publish it from My page when it's ready.", "শুধু আপনি এই পেজ দেখতে পাচ্ছেন। প্রস্তুত হলে 'আমার পেজ' থেকে প্রকাশ করুন।")
            : t("This is the page your patients see.", "রোগীরা এই পেজটি দেখেন।")}{" "}
          <Link href="/doctor/page" className="font-medium underline underline-offset-2">{t("Edit my page", "পেজ সম্পাদনা")}</Link>
        </div>
      )}

      <main className="mx-auto w-full max-w-[952px] px-4 pb-28 md:px-8 md:pb-16">
        {doctor.notice && (
          <div className="rise mt-4 flex items-start gap-3 rounded-16 bg-brand-subtle px-4 py-3 text-text-primary md:mt-6" style={rise(0)}>
            <Megaphone size={18} className="mt-0.5 shrink-0 text-text-brand" aria-hidden />
            <p className="text-body-2">{doctor.notice}</p>
          </div>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-14">
          {/* ── Who ─────────────────────────────────────────────── */}
          <section className="pt-6 md:pt-12" aria-labelledby="doctor-name">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
              <Avatar doctor={doctor} />
              <div className="min-w-0">
                <h1 id="doctor-name" className="rise text-h1 font-semibold text-text-primary md:text-title-2" style={rise(1)}>{doctor.name}</h1>
                <p className="rise mt-1.5 text-body-1 font-medium text-text-primary" style={rise(2)}>{doctor.specialty}</p>
                {doctor.degrees && <p className="rise mt-0.5 text-body-1 text-text-secondary" style={rise(2)}>{doctor.degrees}</p>}
                <div className="rise mt-4" style={rise(3)}><StatusChip lang={lang} status={status} /></div>
              </div>
            </div>

            {facts.length > 0 && (
              <ul className="rise mt-5 flex flex-wrap gap-x-5 gap-y-2 text-body-2 text-text-secondary" style={rise(4)}>
                {facts.map((f) => <li key={f.text} className="flex items-center gap-1.5">{f.icon}{f.text}</li>)}
              </ul>
            )}

            {/* Quick actions: the three things people do from a shared link. */}
            <div className="rise mt-6 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap" style={rise(5)}>
              {doctor.phone && <a href={tel(doctor.phone)} className={ACTION}><Phone size={20} aria-hidden /><span>{t("Call", "ফোন")}</span></a>}
              {where && <a href={mapsLink(where, doctor.map_url)} target="_blank" rel="noreferrer" className={ACTION}><Navigation size={20} aria-hidden /><span>{t("Directions", "পথ দেখুন")}</span></a>}
              <ShareButton name={doctor.name} className={ACTION} />
            </div>
          </section>

          {/* ── Book (sticky beside everything on wide screens) ───── */}
          <aside className="rise mt-8 min-w-0 md:row-span-2 md:mt-12" style={rise(4)} aria-label={t("Booking", "বুকিং")}>
            <div className="md:sticky md:top-6">
              <QuickBook doctor={{ id: doctor.id, slug: doctor.slug, phone: doctor.phone, fees: doctor.fees, online: doctor.online }} days={days} today={today} paused={paused} />
            </div>
          </aside>

          {/* ── Everything else ─────────────────────────────────── */}
          <div className="mt-10 flex min-w-0 flex-col gap-10 md:mt-12">
            {(doctor.bio || doctor.expertise.length > 0) && (
              <Section title={t("About", "পরিচিতি")}>
                {doctor.bio && <ReadMore text={doctor.bio} />}
                {doctor.expertise.length > 0 && (
                  <div className={cx(doctor.bio && "mt-4")}>
                    <p className="text-label-3 font-medium text-text-primary">{t("Treats", "যেসব সমস্যার চিকিৎসা করেন")}</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {doctor.expertise.map((x) => <li key={x}><Tag>{x}</Tag></li>)}
                    </ul>
                  </div>
                )}
              </Section>
            )}

            <Section title={doctor.other_chambers.length ? t("Chambers", "চেম্বারসমূহ") : t("Chamber", "চেম্বার")} id="chamber">
              {where ? (
                <div>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-12 bg-brand-subtle text-text-brand"><MapPin size={18} aria-hidden /></span>
                    <div className="min-w-0">
                      {doctor.chamber && <p className="text-body-1 font-medium text-text-primary">{doctor.chamber}</p>}
                      {doctor.address && <p className="text-body-1 text-text-secondary">{doctor.address}</p>}
                      {doctor.landmark && <p className="mt-0.5 text-body-2 text-text-secondary">{doctor.landmark}</p>}
                      {doctor.other_chambers.length > 0 && <p className="mt-1 text-body-3 font-medium text-text-brand">{t("Online booking is for this chamber", "অনলাইন বুকিং এই চেম্বারের জন্য")}</p>}
                    </div>
                  </div>
                  <div className="mt-4"><MapReveal query={where} title={t(`Map of ${doctor.chamber ?? "the chamber"}`, "চেম্বারের ম্যাপ")} /></div>
                </div>
              ) : (
                <p className="text-body-1 text-text-secondary">{t("Call the chamber for the address.", "ঠিকানার জন্য চেম্বারে ফোন করুন।")}</p>
              )}

              {doctor.other_chambers.length > 0 && (
                <ul className="mt-6 flex flex-col">
                  {doctor.other_chambers.map((c) => {
                    const q = [c.name, c.address].filter(Boolean).join(", ");
                    return (
                      <li key={c.id} className="flex flex-col gap-1 border-t border-border-tertiary py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                        <div className="min-w-0">
                          <p className="text-body-1 font-medium text-text-primary">{c.name || c.address}</p>
                          {c.name && c.address && <p className="text-body-2 text-text-secondary">{c.address}</p>}
                          {c.landmark && <p className="text-body-2 text-text-secondary">{c.landmark}</p>}
                          {c.hours && <p className="mt-1 flex items-center gap-1.5 text-body-2 text-text-primary"><Clock size={14} aria-hidden />{c.hours}</p>}
                        </div>
                        <div className="flex shrink-0 gap-4">
                          {c.phone && <a href={tel(c.phone)} className={LINK}><Phone size={16} aria-hidden />{phoneText(c.phone)}</a>}
                          {q && <a href={mapsLink(q, c.map_url)} target="_blank" rel="noreferrer" className={LINK}><Navigation size={16} aria-hidden />{t("Directions", "পথ")}</a>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <Section title={t("Visiting hours", "রোগী দেখার সময়")}>
              <dl className="overflow-hidden rounded-16 border border-border-tertiary">
                {lines.map((l, i) => {
                  const isToday = l.keys.includes(todayKey);
                  return (
                    <div key={l.days} className={cx("flex justify-between gap-4 px-4 py-3 text-body-1", i > 0 && "border-t border-border-tertiary", isToday && "bg-brand-subtle")}>
                      <dt className={cx("flex flex-wrap items-center gap-2", isToday ? "font-medium text-text-primary" : "text-text-secondary")}>
                        {l.days}
                        {isToday && <span className="rounded-control bg-brand-base px-2 py-0.5 text-body-3 font-medium text-text-inverted">{t("Today", "আজ")}</span>}
                      </dt>
                      <dd className="text-right text-text-primary">
                        {l.times.map((x) => <span key={x} className="block">{x}</span>)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <p className="mt-2 text-body-3 text-text-secondary">{t("Patients are seen by serial. Come 15 minutes before your time.", "সিরিয়াল অনুযায়ী দেখা হয়। সময়ের ১৫ মিনিট আগে আসুন।")}</p>
            </Section>

            {doctor.education.length > 0 && (
              <Section title={t("Training and experience", "প্রশিক্ষণ ও অভিজ্ঞতা")}>
                <ol className="flex flex-col gap-5 border-l border-border-tertiary pl-6">
                  {doctor.education.map((e) => (
                    <li key={e.id} className="relative">
                      <span aria-hidden className="absolute -left-[34px] top-0.5 grid size-5 place-items-center rounded-full border border-border-tertiary bg-background-primary text-text-brand">
                        <GraduationCap size={12} />
                      </span>
                      <p className="text-body-1 font-medium text-text-primary">{e.title}</p>
                      {(e.place || e.year) && <p className="text-body-2 text-text-secondary">{[e.place, e.year && digits(lang, e.year)].filter(Boolean).join(", ")}</p>}
                    </li>
                  ))}
                </ol>
              </Section>
            )}

            {doctor.sections.map((s) => (
              <Section key={s.id} title={s.title}>
                <p className="whitespace-pre-line text-body-1 text-text-secondary">{s.body}</p>
              </Section>
            ))}

            {(phones.length > 0 || doctor.email) && (
              <Section title={t("Contact", "যোগাযোগ")} id="contact">
                <ul className="flex flex-col">
                  {phones.map((c, i) => (
                    <li key={c.id} className={cx("flex items-center justify-between gap-3 py-3", i > 0 && "border-t border-border-tertiary")}>
                      <div className="min-w-0">
                        <p className="text-body-2 text-text-secondary">{c.label || t("Phone", "ফোন")}</p>
                        <p className="text-body-1 font-medium text-text-primary">{phoneText(c.phone)}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {c.whatsapp && (
                          <a href={wa(c.phone)} target="_blank" rel="noreferrer" aria-label={t(`WhatsApp ${phoneText(c.phone)}`, `হোয়াটসঅ্যাপ ${phoneText(c.phone)}`)} className={ROUND}><MessageCircle size={18} aria-hidden /></a>
                        )}
                        <a href={tel(c.phone)} aria-label={t(`Call ${phoneText(c.phone)}`, `${phoneText(c.phone)} নম্বরে ফোন`)} className={ROUND}><Phone size={18} aria-hidden /></a>
                      </div>
                    </li>
                  ))}
                  {doctor.email && (
                    <li className={cx("flex items-center justify-between gap-3 py-3", phones.length > 0 && "border-t border-border-tertiary")}>
                      <div className="min-w-0">
                        <p className="text-body-2 text-text-secondary">{t("Email", "ইমেইল")}</p>
                        <p className="truncate text-body-1 font-medium text-text-primary">{doctor.email}</p>
                      </div>
                      <a href={`mailto:${doctor.email}`} aria-label={t("Send an email", "ইমেইল পাঠান")} className={ROUND}><Mail size={18} aria-hidden /></a>
                    </li>
                  )}
                </ul>
              </Section>
            )}

            <section className="border-t border-border-tertiary pt-5">
              <p className="text-body-2 text-text-secondary">
                {t("The doctor added their own photo, name, specialty and degrees. BookMyDoc hasn't checked them.", "ছবি, নাম, বিশেষত্ব ও ডিগ্রি চিকিৎসক নিজে দিয়েছেন। BookMyDoc এগুলো যাচাই করেনি।")}
              </p>
              <ReportPage doctorId={doctor.id} />
            </section>
          </div>
        </div>
      </main>
      <MobileBookBar slug={doctor.slug} name={doctor.name} paused={paused} />
    </PublicFrame>
  );
}

const ACTION = "flex h-11 items-center justify-center gap-2 rounded-control border border-border-secondary bg-background-primary px-4 text-label-3 font-medium text-text-primary transition-colors hover:border-brand-base hover:text-text-brand";
const LINK = "flex h-9 items-center gap-1.5 text-label-3 font-medium text-text-brand hover:underline";
const ROUND = "grid size-10 place-items-center rounded-control border border-border-secondary text-text-primary transition-colors hover:border-brand-base hover:text-text-brand";

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="mb-3 text-h5 font-semibold text-text-primary">{title}</h2>
      {children}
    </section>
  );
}

function Avatar({ doctor }: { doctor: PublicDoctor }) {
  return (
    <div className="rise relative isolate w-fit shrink-0" style={rise(0)}>
      {doctor.photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={doctor.photo_url} alt={doctor.name} width={144} height={144} className="size-28 rounded-24 bg-background-secondary object-cover md:size-36" />
      ) : (
        <span aria-hidden className="block rounded-24 bg-background-primary">
          <span className="grid size-28 place-items-center rounded-24 bg-brand-subtle text-title-3 font-semibold text-text-brand md:size-36">{initialsOf(doctor.name)}</span>
        </span>
      )}
      {/* A thin frame in the doctor's colour, offset behind the photo. */}
      <span aria-hidden className="absolute -bottom-2 -right-2 -z-10 size-full rounded-24 border-2 border-brand-base opacity-25" />
    </div>
  );
}

function StatusChip({ lang, status }: { lang: Lang; status: LiveStatus }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  if (status.kind === "none") return null;
  if (status.kind === "now") {
    return (
      <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control bg-status-success-lighter px-3 py-1.5 text-label-3 font-medium text-status-success-dark">
        <span className="live-dot size-2 rounded-full bg-status-success-base" aria-hidden />
        {t("Seeing patients now", "এখন রোগী দেখছেন")}
        {status.serving && <><span aria-hidden className="h-3 w-px bg-current opacity-30" /><span className="font-semibold">{t(`Serial ${status.serving} is in`, `সিরিয়াল ${digits(lang, status.serving)} চলছে`)}</span></>}
        <span className="hidden items-center gap-2 sm:inline-flex"><span aria-hidden className="h-3 w-px bg-current opacity-30" /><span className="font-normal opacity-80">{t(`until ${time(lang, status.until)}`, `${time(lang, status.until)} পর্যন্ত`)}</span></span>
      </p>
    );
  }
  const text = status.kind === "later"
    ? t(`Sits today from ${time(lang, status.at)}`, `আজ ${time(lang, status.at)} থেকে বসবেন`)
    : t(`Next sitting ${longDate(lang, status.date)}, ${time(lang, status.at)}`, `পরবর্তী বসবেন ${longDate(lang, status.date)}, ${time(lang, status.at)}`);
  return (
    <p className="inline-flex items-center gap-2 rounded-control bg-background-secondary px-3 py-1.5 text-label-3 font-medium text-text-primary">
      <span className="size-2 rounded-full bg-border-secondary" aria-hidden />
      {text}
    </p>
  );
}

/** 1.34: a page that isn't published, or a wrong link. */
export function PageMissing({ lang }: { lang: Lang }) {
  return (
    <PublicFrame lang={lang}>
      <main className="mx-auto w-full max-w-[528px] px-4 py-16 text-center">
        <h1 className="text-h3 font-semibold text-text-primary">{pick(lang, "This page isn't available", "এই পেজটি পাওয়া যাচ্ছে না")}</h1>
        <p className="pt-2 text-body-1 text-text-secondary">{pick(lang, "Check the link, or ask the chamber for the right one.", "লিংকটি দেখে নিন, বা চেম্বারের কাছে সঠিক লিংক চান।")}</p>
      </main>
    </PublicFrame>
  );
}
