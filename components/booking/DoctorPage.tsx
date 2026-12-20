// A doctor's public page: who they are, where and when they sit, and booking.
// Everything shown comes from the doctor's own profile and schedule; sections
// with nothing to show are left out.
import Link from "next/link";
import { MapPin, Phone } from "lucide-react";
import { ButtonLink } from "@/components/ds";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import { initials, phoneLabel } from "@/lib/doctor/format";
import { weekday, type DayAvailability, type DaySchedule } from "@/lib/booking/slots";
import { BookingPanel } from "./BookingPanel";

export type PublicDoctor = {
  id: string; slug: string; name: string; specialty: string;
  phone: string | null; hospital: string | null; address: string | null; city: string | null; bio: string | null;
  photo_url: string | null; logo_url: string | null; services: string[]; years: number | null;
};

type Props = {
  doctor: PublicDoctor;
  week: Record<string, DaySchedule>;
  days: DayAvailability[];
  today: string;
  blocked: string[];
  me: { name: string } | null;
  isOwner: boolean;
  initialDate?: string;
};

// Bangladesh week: Saturday first.
const WEEK = [["Sat", "Saturday"], ["Sun", "Sunday"], ["Mon", "Monday"], ["Tue", "Tuesday"], ["Wed", "Wednesday"], ["Thu", "Thursday"], ["Fri", "Friday"]];
const SHORT = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

const FAQ = [
  ["Do I need an account to book?", "No. A name and mobile number are enough. An account is optional, and keeps your visits and prescriptions on your phone."],
  ["What is the serial number for?", "It's your place in the doctor's list that day. You see it as soon as you book. Give it at the front desk when you arrive."],
  ["Can I book for my parents or children?", "Yes. Enter the patient's own name and age. You can use your mobile number for the whole family."],
];

export function DoctorPage({ doctor, week, days, today, blocked, me, isOwner, initialDate }: Props) {
  const place = [doctor.address, doctor.city].filter(Boolean).join(", ");
  const map = [doctor.hospital, place].filter(Boolean).join(", ");
  const cancel = me ? "Sign in and open Visits to cancel a booking." : "If you booked while signed in, open Visits in your account.";
  const faq = [...FAQ, ["How do I cancel?", `${cancel}${doctor.phone ? ` Otherwise call ${phoneLabel(doctor.phone).replace(/[ -]/g, (c) => (c === "-" ? "\u2011" : "\u00a0"))}.` : " Otherwise contact the chamber."}`]];

  return (
    <div className="min-h-dvh bg-background-primary">
      {isOwner && (
        <div className="bg-background-dark-strong px-4 py-2 text-center text-body-2 text-text-inverted">
          This is the page your patients see. <Link href="/doctor/settings" className="font-medium underline underline-offset-2">Edit your profile and hours</Link>
        </div>
      )}
      <header className="border-b border-border-tertiary">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <span className="flex min-w-0 items-center gap-2.5">
            {doctor.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={doctor.logo_url} alt="" className="size-8 shrink-0 rounded-8 object-cover" />
            ) : (
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-8 bg-brand-base text-label-4 font-semibold text-text-on-brand">{initials(doctor.name)}</span>
            )}
            <span className="truncate text-label-2 font-semibold text-text-primary">{doctor.hospital || doctor.name}</span>
          </span>
          <ButtonLink href={isOwner ? "/doctor" : me ? "/patient" : "/login?next=/patient"} size="sm" variant="ghost">
            {isOwner ? "Open my workspace" : me ? "My visits" : "Sign in"}
          </ButtonLink>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-x-16 gap-y-10 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:py-14">
        <section className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          {doctor.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={doctor.photo_url} alt={doctor.name} className="size-28 shrink-0 rounded-24 object-cover sm:size-40" />
          ) : (
            <span aria-hidden className="grid size-28 shrink-0 place-items-center rounded-24 bg-brand-subtle text-title-3 font-semibold text-text-brand sm:size-40">{initials(doctor.name)}</span>
          )}
          <div className="min-w-0">
            <h1 className="text-title-2 font-semibold text-balance text-text-primary">{doctor.name}</h1>
            <p className="mt-2 text-h5 text-text-secondary">{doctor.specialty}</p>
            {doctor.years && <p className="mt-1 text-body-1 text-text-secondary">{doctor.years} years in practice</p>}
            {doctor.phone && (
              <a href={`tel:${doctor.phone}`} className="mt-3 inline-flex min-h-11 items-center gap-2 text-body-1 font-medium text-text-brand underline-offset-4 hover:underline">
                <Phone size={18} aria-hidden /> {phoneLabel(doctor.phone)}
              </a>
            )}
          </div>
        </section>

        <div id="book" className="scroll-mt-6 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <BookingPanel doctor={{ id: doctor.id, name: doctor.name, services: doctor.services, phone: doctor.phone, hospital: doctor.hospital }} days={days} today={today} me={me} initialDate={initialDate} />
        </div>

        <div className="flex flex-col gap-12">
          <div className="grid gap-8 border-t border-border-tertiary pt-8 sm:grid-cols-2">
            {map && (
              <section aria-labelledby="place-h">
                <h2 id="place-h" className="text-h5 font-semibold text-text-primary">Where</h2>
                {doctor.hospital && <p className="mt-3 text-body-1 font-medium text-text-primary">{doctor.hospital}</p>}
                {place && <p className="mt-1 text-body-1 text-text-secondary">{place}</p>}
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(map)}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 text-body-2 font-medium text-text-brand underline-offset-4 hover:underline">
                  <MapPin size={16} aria-hidden /> Open in Google Maps
                </a>
              </section>
            )}
            <section aria-labelledby="hours-h">
              <h2 id="hours-h" className="text-h5 font-semibold text-text-primary">Hours</h2>
              <dl className="mt-3 text-body-2">
                {WEEK.map(([key, label]) => {
                  const now = weekday(today) === key;
                  const s = week[key];
                  return (
                    <div key={key} className={cx("flex justify-between gap-4 py-1.5", now ? "font-semibold text-text-primary" : "text-text-secondary")}>
                      <dt>{label}{now && " (today)"}</dt>
                      <dd className="tabular-nums">{s?.is_open ? `${s.start_time} to ${s.end_time}` : "Closed"}</dd>
                    </div>
                  );
                })}
              </dl>
              {blocked.length > 0 && <p className="mt-2 text-body-2 text-text-secondary">Also closed on {blocked.slice(0, 6).map((d) => SHORT.format(new Date(d + "T00:00:00Z"))).join(", ")}{blocked.length > 6 ? " and other days shown in the calendar" : ""}.</p>}
            </section>
          </div>

          {doctor.bio && (
            <section aria-labelledby="about-h" className="max-w-[68ch]">
              <h2 id="about-h" className="text-h5 font-semibold text-text-primary">About</h2>
              <p className="mt-3 whitespace-pre-line text-body-1 leading-7 text-text-secondary">{doctor.bio}</p>
            </section>
          )}

          {doctor.services.length > 1 && (
            <section aria-labelledby="services-h">
              <h2 id="services-h" className="text-h5 font-semibold text-text-primary">Services</h2>
              <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
                {doctor.services.map((s) => <li key={s} className="border-b border-border-tertiary py-3 text-body-1 text-text-primary">{s}</li>)}
              </ul>
            </section>
          )}

          <section aria-labelledby="faq-h">
            <h2 id="faq-h" className="text-h5 font-semibold text-text-primary">Before you book</h2>
            <dl className="mt-3 divide-y divide-border-tertiary">
              {faq.map(([q, a]) => (
                <div key={q} className="py-4">
                  <dt className="text-body-1 font-medium text-text-primary">{q}</dt>
                  <dd className="mt-1 max-w-[68ch] text-body-1 text-text-secondary">{a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>

      <footer className="border-t border-border-tertiary">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-body-2 text-text-secondary sm:flex-row sm:items-center sm:justify-between md:px-6">
          <span>{doctor.name}</span>
          <Link href="/" className="inline-flex items-center gap-2">Booking by <Logo size={20} /></Link>
        </div>
      </footer>
    </div>
  );
}
