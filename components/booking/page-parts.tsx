"use client";
// The moving parts of a doctor's public page: the booking card with the next
// free days and times, the phone's sticky "Book" bar, Share, "Read more" and
// a map that only loads when asked for (no Google request until then).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, Link2, MapPin, Share2, Video } from "lucide-react";
import { Badge, ButtonLink } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { dayName, digits, phoneText, taka, time } from "@/lib/i18n";
import type { DayAvailability } from "@/lib/booking/slots";
import type { Fee } from "@/lib/fees";
import { freeSlots, useDaySlots } from "./parts";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekdayOf = (iso: string) => WEEKDAY[new Date(iso + "T00:00:00Z").getUTCDay()];

type CardDoctor = { id: string; slug: string; phone: string | null; fees: Fee[]; online: boolean };

/** "Book a visit": a strip of the next open days, then that day's first free times. */
export function QuickBook({ doctor, days, today, paused }: { doctor: CardDoctor; days: DayAvailability[]; today: string; paused: boolean }) {
  const { t, lang } = useLang();
  const reduce = useReducedMotion();
  const open = days.filter((d) => d.open).slice(0, 8);
  const firstFree = open.find((d) => d.free > 0)?.date ?? null;
  const [date, setDate] = useState<string | null>(firstFree);
  const { data, loading, error } = useDaySlots(doctor.id, paused ? null : date);
  const free = freeSlots(data);
  const shown = free.slice(0, 6);
  const fees = doctor.fees.filter((f) => f.name);
  const bookHref = `/${doctor.slug}/book${date ? `?date=${date}` : ""}`;
  const label = (iso: string) => (iso === today ? t("Today", "আজ") : dayName(lang, weekdayOf(iso), true));

  if (paused) {
    return (
      <Shell>
        <h2 className="text-h5 font-semibold text-text-primary">{t("Not taking new bookings right now", "এখন নতুন বুকিং নেওয়া হচ্ছে না")}</h2>
        <p className="mt-1 text-body-2 text-text-secondary">
          {doctor.phone
            ? t(`Call the chamber on ${phoneText(doctor.phone)} to ask when booking opens again.`, `কবে বুকিং খুলবে জানতে চেম্বারে ${phoneText(doctor.phone)} নম্বরে ফোন করুন।`)
            : t("Ask the chamber when booking opens again.", "কবে বুকিং খুলবে চেম্বারে জিজ্ঞেস করুন।")}
        </p>
        {doctor.phone && <ButtonLink href={`tel:${doctor.phone.replace(/[^\d+]/g, "")}`} variant="secondary" fullWidth className="mt-4">{t("Call the chamber", "চেম্বারে ফোন করুন")}</ButtonLink>}
        <FeeList fees={fees} />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-h5 font-semibold text-text-primary">{t("Book a visit", "ভিজিট বুক করুন")}</h2>
        {doctor.online && <Badge color="brand" size="sm" leftIcon={<Video size={12} aria-hidden />}>{t("Video visits too", "ভিডিও ভিজিটও")}</Badge>}
      </div>

      {open.length === 0 || !firstFree ? (
        <div className="mt-3">
          <p className="text-label-3 font-medium text-text-primary">{t("Every time is taken for the next 30 days", "আগামী ৩০ দিনের সব সময় বুক হয়ে গেছে")}</p>
          <p className="mt-1 text-body-2 text-text-secondary">{t("The chamber can tell you if someone cancels.", "কেউ বাতিল করলে চেম্বার আপনাকে জানাতে পারবে।")}</p>
          {doctor.phone && <ButtonLink href={`tel:${doctor.phone.replace(/[^\d+]/g, "")}`} variant="secondary" fullWidth className="mt-4">{t(`Call ${phoneText(doctor.phone)}`, `${phoneText(doctor.phone)} নম্বরে ফোন করুন`)}</ButtonLink>}
        </div>
      ) : (
        <>
          <div className="-mx-1 mt-3 flex snap-x gap-2 overflow-x-auto px-1 pb-1 [mask-image:linear-gradient(to_right,black_82%,transparent)] [scrollbar-width:none]" role="listbox" aria-label={t("Choose a day", "দিন বেছে নিন")}>
            {open.map((d) => {
              const sel = d.date === date;
              const can = d.free > 0;
              return (
                <button
                  key={d.date}
                  type="button"
                  role="option"
                  aria-selected={sel}
                  disabled={!can}
                  onClick={() => setDate(d.date)}
                  className={cx(
                    "flex w-[60px] shrink-0 snap-start flex-col items-center rounded-16 border py-2 transition-colors",
                    sel ? "border-brand-base bg-brand-subtle" : can ? "border-border-tertiary bg-background-primary hover:border-border-secondary" : "cursor-not-allowed border-transparent bg-transparent",
                  )}
                >
                  <span className={cx("text-body-3", sel ? "text-text-brand" : "text-text-secondary")}>{label(d.date)}</span>
                  <span className={cx("text-label-1 font-semibold", sel ? "text-text-brand" : can ? "text-text-primary" : "text-[#6b6b6b]")}>{digits(lang, Number(d.date.slice(8)))}</span>
                  <span className={cx("text-[10px] leading-3", sel ? "text-text-brand" : "text-text-secondary")}>
                    {can ? t(`${d.free} free`, `${digits(lang, d.free)}টি খালি`) : t("Full", "পূর্ণ")}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 min-h-[100px]">
            {loading ? (
              <div className="grid grid-cols-3 gap-2">{Array.from({ length: 6 }, (_, i) => <span key={i} aria-hidden className="block h-10 animate-pulse rounded-12 bg-background-tertiary" />)}</div>
            ) : error ? (
              <p className="text-body-2 text-text-secondary">{t("Couldn't load the times. Open booking to see them.", "সময় দেখানো যায়নি। বুকিং খুলে দেখুন।")}</p>
            ) : shown.length === 0 ? (
              <p className="text-body-2 text-text-secondary">{t("No times left on this day.", "এই দিনে আর সময় নেই।")}</p>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={date}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="grid grid-cols-3 gap-2"
                >
                  {shown.map((s) => (
                    <Link
                      key={s.slot}
                      href={`/${doctor.slug}/book?date=${date}&time=${encodeURIComponent(s.slot)}`}
                      className="grid h-10 place-items-center rounded-12 border border-border-secondary bg-background-primary text-label-3 font-medium text-text-primary transition-colors hover:border-brand-base hover:text-text-brand"
                    >
                      {time(lang, s.slot)}
                    </Link>
                  ))}
                </motion.div>
              </AnimatePresence>
            )}
            {free.length > shown.length && (
              <Link href={bookHref} className="mt-2 inline-flex h-9 items-center gap-1 text-label-3 font-medium text-text-brand hover:underline">
                {t(`${free.length - shown.length} more times`, `আরও ${digits(lang, free.length - shown.length)}টি সময়`)} <ChevronRight size={16} aria-hidden />
              </Link>
            )}
          </div>

          <FeeList fees={fees} />
          <ButtonLink href={bookHref} fullWidth className="mt-4">{t("Book an appointment", "অ্যাপয়েন্টমেন্ট বুক করুন")}</ButtonLink>
          <ul className="mt-3 flex flex-col gap-1 text-body-3 text-text-secondary">
            <li className="flex items-center gap-1.5"><Check size={14} className="text-text-brand" aria-hidden />{t("No account needed", "অ্যাকাউন্ট লাগবে না")}</li>
            <li className="flex items-center gap-1.5"><Check size={14} className="text-text-brand" aria-hidden />{t("Your serial number straight away, by SMS too", "সঙ্গে সঙ্গে সিরিয়াল নম্বর, এসএমএসেও")}</li>
            <li className="flex items-center gap-1.5"><Check size={14} className="text-text-brand" aria-hidden />{t("Change or cancel up to 1 hour before", "১ ঘণ্টা আগে পর্যন্ত বদলানো বা বাতিল করা যায়")}</li>
          </ul>
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div id="book-card" className="rounded-20 border border-border-tertiary bg-background-primary p-5 shadow-layered-sm">{children}</div>;
}

function FeeList({ fees }: { fees: Fee[] }) {
  const { t, lang } = useLang();
  const [all, setAll] = useState(false);
  if (!fees.length) return null;
  const shown = all ? fees : fees.slice(0, 4);
  return (
    <div className="mt-4 border-t border-border-tertiary pt-4">
      <p className="text-label-3 font-medium text-text-primary">{t("Services and fees", "সেবা ও ফি")}</p>
      <ul className="mt-1.5">
        {shown.map((f) => (
          <li key={f.id} className="flex items-start justify-between gap-3 py-1 text-body-2">
            <span className="text-text-secondary">
              {f.name}
              {f.follow_up_days ? <span className="block text-body-3">{t(`Within ${f.follow_up_days} days of a visit`, `ভিজিটের ${digits(lang, f.follow_up_days)} দিনের মধ্যে`)}</span> : null}
            </span>
            {f.fee !== null && <span className="shrink-0 font-medium text-text-primary">{taka(lang, f.fee, { free: true })}</span>}
          </li>
        ))}
      </ul>
      {fees.length > 4 && !all && (
        <button type="button" onClick={() => setAll(true)} className="mt-1 h-8 text-label-3 font-medium text-text-brand hover:underline">
          {t(`Show all ${fees.length}`, `সব ${digits(lang, fees.length)}টি দেখুন`)}
        </button>
      )}
      <p className="mt-1 text-body-3 text-text-secondary">{t("Pay at the chamber.", "ফি চেম্বারে দেবেন।")}</p>
    </div>
  );
}

/** Phones only: a bar with "Book" that shows once the booking card is off screen. */
export function MobileBookBar({ slug, name, paused }: { slug: string; name: string; paused: boolean }) {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById("book-card");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  if (paused) return null;
  return (
    <div
      aria-hidden={!show}
      className={cx(
        "fixed inset-x-0 bottom-0 z-30 border-t border-border-tertiary bg-background-primary/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-[translate,opacity] duration-300 md:hidden",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0",
      )}
    >
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-label-3 font-medium text-text-primary">{name}</p>
        <ButtonLink href={`/${slug}/book`} tabIndex={show ? 0 : -1}>{t("Book a visit", "বুক করুন")}</ButtonLink>
      </div>
    </div>
  );
}

/** Share the page: the phone's share sheet, or copy the link. */
export function ShareButton({ name, className }: { name: string; className?: string }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href.split("#")[0];
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* closed the share sheet */
    }
  }
  return (
    <button type="button" onClick={share} className={className}>
      {copied ? <Link2 size={20} aria-hidden /> : <Share2 size={20} aria-hidden />}
      <span>{copied ? t("Link copied", "লিংক কপি হয়েছে") : t("Share", "শেয়ার")}</span>
    </button>
  );
}

/** Long "About" text: four lines, then "Read more". */
export function ReadMore({ text }: { text: string }) {
  const { t } = useLang();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el) setLong(el.scrollHeight > el.clientHeight + 2);
  }, [text]);
  return (
    <div>
      <p ref={ref} className={cx("whitespace-pre-line text-body-1 text-text-secondary", !open && "line-clamp-4")}>{text}</p>
      {(long || open) && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 h-9 text-label-3 font-medium text-text-brand hover:underline" aria-expanded={open}>
          {open ? t("Show less", "কম দেখুন") : t("Read more", "আরও পড়ুন")}
        </button>
      )}
    </div>
  );
}

/** The map stays a quiet card until someone asks for it. */
export function MapReveal({ query, title }: { query: string; title: string }) {
  const { t } = useLang();
  const [on, setOn] = useState(false);
  if (on) {
    return (
      <iframe
        title={title}
        src={`https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`}
        className="h-56 w-full rounded-16 border border-border-tertiary md:h-64"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setOn(true)}
      className="group relative flex h-28 w-full items-center justify-center overflow-hidden rounded-16 border border-border-tertiary bg-background-secondary text-label-3 font-medium text-text-primary"
    >
      <span aria-hidden className="absolute inset-0 opacity-60 [background-image:linear-gradient(var(--color-border-tertiary)_1px,transparent_1px),linear-gradient(90deg,var(--color-border-tertiary)_1px,transparent_1px)] [background-size:24px_24px]" />
      <span className="relative flex items-center gap-2 rounded-control bg-background-primary px-4 py-2 shadow-layered-xs transition-transform group-hover:-translate-y-0.5">
        <MapPin size={18} className="text-text-brand" aria-hidden /> {t("Show the map", "ম্যাপ দেখুন")}
      </span>
    </button>
  );
}
