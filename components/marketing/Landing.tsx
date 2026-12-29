// Home page for doctors: Figma "Book My Doc" › Doctor Journey › 1.1 What it does and costs
// (web frame 29:1569, mobile frame 29:2324). Every image and icon is the asset exported
// from that file, stored under /public/landing.
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ButtonLink } from "@/components/ds";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import css from "./landing.module.css";

const SIGN_UP = "/admin/register";
const SIGN_IN = "/login";
const A = "/landing";

/** Content column: 1152 wide at 1440, like the frame's 144 px side margins. */
const WRAP = "mx-auto w-full max-w-[1152px]";
/** Section side padding below the 1280 breakpoint. */
const GUTTER = "px-4 md:px-8 xl:px-0";

/** Start time for one step of the hero entrance (see landing.module.css). */
const at = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
/** Step in the headline stagger (global `rise` utility). */
const step = (i: number) => ({ "--i": i }) as CSSProperties;

const NAV = [
  ["Features", "#features"],
  ["Getting started", "#getting-started"],
  ["Pricing", "#pricing"],
  ["Questions", "#questions"],
] as const;

const STATS = [
  ["৳0", "to start"],
  ["30 days", "of bookings ahead"],
  ["1 phone", "is all you need"],
] as const;

const FEATURES = [
  { icon: "feature-offline.svg", tile: "bg-accent-sky-lighter", title: "Works without internet", body: "If the connection drops, carry on. Your work is saved on your device and sent when you're back online." },
  { icon: "feature-assistant.svg", tile: "bg-accent-yellow-light", title: "Alone or with an assistant", body: "Run the desk yourself, or let your assistant do it from their own phone." },
  { icon: "feature-private.svg", tile: "bg-accent-teal-light", title: "Medical details stay with you", body: "Your assistant sees the list and the payments. Prescriptions and patient files are only for you." },
  { icon: "feature-language.svg", tile: "bg-brand-subtle", title: "Bangla or English", body: "Choose the language you read fastest. Prescription dosing always prints in Bangla." },
] as const;

const STEPS = [
  ["Create your account", "Add your name, specialty, degrees, email and mobile number, then choose a password. We send a code to your email to check it."],
  ["Start on Free", "Every account starts on the Free plan, with every feature. You move to Starter or Pro only if you need more appointments."],
  ["Set up your chamber", "Add your address, hours, services and fees. Or ask us to fill it in with you on a call."],
  ["Check it and publish", "See your page as patients will. It stays private until you publish it, then you get a link and a QR code to share."],
] as const;

const PLANS = [
  { name: "Free", price: "৳0", unit: "for as long as you like", alt: "No payment needed", limit: "30 appointments a month", fit: "For trying it out, or a small chamber." },
  { name: "Starter", price: "৳1,000", unit: "a month", alt: "or ৳10,000 a year, two months free", limit: "200 appointments a month", fit: "For a few regular sessions a week." },
  { name: "Pro", price: "৳2,000", unit: "a month", alt: "or ৳20,000 a year, two months free", limit: "No limit on appointments", fit: "For busy chambers." },
] as const;

const INCLUDED = ["Your own booking page and QR code", "You and one assistant", "Prescriptions, files and earnings", "Help with setup by phone"];

// The first answer is the design's own text. The others follow what the journeys in the same
// Figma file show for limits (13.2–13.3), renewal, bKash/Nagad payment (13.6), online visits
// (1.15) and working offline (11.3).
const QUESTIONS = [
  ["Do I need an assistant?", "No. You can check patients in, add walk-ins, call the next patient and record fees yourself. You can add an assistant later with their phone number."],
  ["What happens when I reach my monthly limit?", "Online booking closes until the 1st of next month. You and your assistant can still add patients at the chamber, and you can move to a bigger plan at any time."],
  ["What happens if I don't renew a paid plan?", "You go back to Free when the plan ends. Your patients, prescriptions and reports stay where they are. If you renew early, you don't lose any days."],
  ["How do I pay for a plan?", "With bKash or Nagad. Send the amount to the number shown, then enter the transaction ID. We check it and move you to the new plan."],
  ["Do patients pay through BookMyDoc?", "No. Patients pay you at the chamber, as they do now. For online visits you can add your own bKash or Nagad number, and patients send the fee to you."],
  ["Can I see patients online?", "Yes. Turn on online visits and choose how long each one takes. Patients choose the chamber or an online visit when they book, and you call them by video."],
  ["What needs the internet?", "Booking, and changes to your team, your page and your days off. Without internet you can keep working through today's list and print prescriptions. Your work is saved on your device and sent when you're back online."],
  ["Do patients need to install an app?", "No. They open your link in any browser, pick a time and get a serial number. They don't need an account."],
  ["Can I use it for two chambers?", "Each account is one chamber, with its own page, hours and fees. For a second chamber, make a second account with another email address."],
] as const;

export function Landing() {
  return (
    <div className="bg-background-primary text-text-primary">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-8 focus:bg-background-primary focus:px-4 focus:py-3">
        Skip to content
      </a>
      <TopBar />
      <main id="main" className="pb-3 md:pt-3">
        <Hero />
        <Stats />
        <Features />
        <Showcase />
        <Steps />
        <Pricing />
        <Questions />
        <Closing />
      </main>
    </div>
  );
}

/* ── Pieces ─────────────────────────────────────────────────────────────── */

/** A static SVG from the Figma export, drawn at its own root size. */
function Svg({ src, w, h, className, style }: { src: string; w: number; h: number; className?: string; style?: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element -- small static SVG icons, nothing to optimise
  return <img src={`${A}/${src}`} width={w} height={h} alt="" aria-hidden className={cx("block shrink-0", className)} style={style} />;
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center rounded-control border border-brand-subtle bg-brand-subtle px-3 text-label-3 font-medium text-brand-hover">
      {children}
    </span>
  );
}

function Dot({ tone, children }: { tone: "success" | "error" | "info"; children: ReactNode }) {
  const tones = {
    success: "border-status-success-light bg-status-success-lighter text-status-success-dark [--dot:var(--color-status-success-base)]",
    error: "border-status-error-light bg-status-error-lighter text-status-error-dark [--dot:var(--color-status-error-base)]",
    info: "border-status-info-light bg-status-info-lighter text-status-info-dark [--dot:var(--color-status-info-base)]",
  };
  return (
    <span className={cx("inline-flex h-5 shrink-0 items-center gap-1.5 rounded-6 border px-2 text-label-4 font-medium", tones[tone])}>
      <span className="size-1.5 rounded-full bg-(--dot)" aria-hidden />
      {children}
    </span>
  );
}

/** White "Start free" pill used on the blue panels. */
function StartFreeOnBlue({ className }: { className?: string }) {
  return (
    <ButtonLink
      href={SIGN_UP}
      size="lg"
      variant="ghost"
      className={cx("bg-background-primary font-medium text-brand-hover hover:bg-white/90", className)}
      rightIcon={<Svg src="icon-arrow-right-brand.svg" w={16} h={16} />}
    >
      Start free
    </ButtonLink>
  );
}

/** Figma's white logo for dark panels: its thirteen exported vector layers, placed as in the file. */
const WHITE_LOGO: { box: string; bleed?: string }[] = [
  { box: "8.07% 90.39% 26.93% 1.88%", bleed: "-5.24% -10.16%" },
  { box: "54.2% 81.69% 8.06% 9.61%", bleed: "-9.03%" },
  { box: "63.63% 84.49% 26.93% 13.96%", bleed: "-22.22% -31.25%" },
  { box: "70.13% 85.36% 24% 13.28%" },
  { box: "29.39% 66.04% 29.39% 26.36%" },
  { box: "39.4% 58.58% 28.98% 34.32%" },
  { box: "39.4% 51.15% 28.98% 41.75%" },
  { box: "29.39% 43.71% 29.39% 49.46%" },
  { box: "29.39% 33.33% 29.39% 56.62%" },
  { box: "39.93% 25.4% 15.24% 67.87%" },
  { box: "29.39% 15.96% 29.39% 75.74%" },
  { box: "39.4% 8.5% 28.98% 84.4%" },
  { box: "39.4% 1.49% 28.98% 91.84%" },
];

function WhiteLogo() {
  return (
    <span role="img" aria-label="BookMyDoc" className="relative block h-[27.891px] w-[121px] shrink-0 overflow-hidden">
      {WHITE_LOGO.map(({ box, bleed }, i) => (
        <span key={i} className="absolute" style={{ inset: box }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- exported vector layer */}
          <img src={`${A}/logo-white/v${i}.svg`} alt="" className="absolute block size-full max-w-none" style={{ inset: bleed ?? 0 }} />
        </span>
      ))}
    </span>
  );
}

/* ── Sections ───────────────────────────────────────────────────────────── */

function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-border-tertiary bg-background-primary">
      <div className={cx(WRAP, GUTTER, "flex h-16 items-center justify-between gap-4")}>
        <Link href="/" className="flex h-11 items-center gap-3 rounded-8" aria-label="BookMyDoc home">
          <span className="grid size-7 place-items-center md:hidden">
            <Svg src="logo-mark.svg" w={21.7292} h={25.2292} />
          </span>
          <span className="hidden md:block">
            <Logo size={27.8906} />
          </span>
          <span className="border-l border-border-secondary pl-3 text-label-3 font-medium text-text-secondary">For doctors</span>
        </Link>

        <nav aria-label="On this page" className="hidden items-center gap-8 lg:flex">
          {NAV.map(([label, href]) => (
            <a key={href} href={href} className="flex h-11 items-center rounded-8 text-label-3 font-medium text-text-secondary hover:text-text-primary">
              {label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1 md:gap-3">
          {/* Bangla pages aren't built yet; the control is in place for when they are. */}
          <button
            type="button"
            lang="bn"
            aria-disabled="true"
            title="Bangla is coming soon"
            className="flex h-11 cursor-default items-center gap-2 rounded-control px-2 text-label-3 font-medium text-text-secondary"
          >
            <Svg src="nav-language.svg" w={20} h={20} className="hidden md:block" />
            বাংলা
          </button>
          <Link
            href={SIGN_IN}
            className="flex h-11 items-center justify-center rounded-control border border-border-secondary px-4 text-label-3 font-medium text-text-secondary hover:bg-background-hover"
          >
            Sign in
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="md:px-3">
      <div className={cx(css.heroBg, "overflow-hidden md:rounded-24")}>
        <div className={cx(WRAP, "flex flex-col gap-8 px-4 pt-12 md:px-8 xl:grid xl:h-[664px] xl:grid-cols-[561.34px_534.64px] xl:gap-14 xl:px-0 xl:pt-6")}>
          <div className="xl:self-center xl:pb-6">
            <h1 id="hero-title" style={step(0)} className="rise text-title-2 font-semibold text-text-inverted md:text-display">
              Your chamber, on your phone
            </h1>
            <p style={step(1)} className="rise max-w-[477px] pt-4 text-h5 font-normal text-text-inverted md:pt-5">
              Online booking, the day&apos;s patient list and prescriptions, for doctors who run their own chamber.
            </p>
            <div style={step(2)} className="rise flex flex-col gap-3 pt-8 sm:flex-row">
              <StartFreeOnBlue />
              <ButtonLink href="#how-it-works" size="lg" variant="ghost" className="border-white/50 font-medium text-text-inverted hover:bg-white/10">
                See how it works
              </ButtonLink>
            </div>
            <p style={step(3)} className="rise pt-4 text-body-2 text-text-inverted">Free for up to 30 appointments a month. No payment needed.</p>
          </div>

          <HeroArt />
        </div>
      </div>
    </section>
  );
}

function HeroArt() {
  return (
    <div
      role="img"
      aria-label="A smiling doctor, surrounded by the day's serial numbers, a patient list, a new online booking and the money collected today"
      className={cx(css.art, "xl:self-end")}
    >
      <span style={at(120)} className={cx(css.ring, css.inArt, "rounded-full border border-white/25")} />
      <span style={at(180)} className={cx(css.disc, css.inArt, "rounded-full bg-white/15")} />
      <Image
        src={`${A}/hero-doctor.png`}
        width={926}
        height={1400}
        alt=""
        loading="eager"
        fetchPriority="high"
        sizes="(min-width: 768px) 381px, 274px"
        style={at(240)}
        className={cx(css.photo, css.inArt, "object-cover")}
      />
      <span style={at(620)} className={cx(css.b2, css.inPop, "grid size-10 place-items-center rounded-full bg-white/20 text-label-3 font-semibold text-text-inverted")}>2</span>
      <span style={at(710)} className={cx(css.b3, css.inPop, "grid size-12 place-items-center rounded-full bg-white/20 text-label-2 font-semibold text-text-inverted")}>3</span>
      <span style={at(800)} className={cx(css.b4, css.inPop, css.calling, "grid size-16 place-items-center rounded-full bg-accent-yellow-base text-h3 font-semibold text-text-primary shadow-layered-lg")}>4</span>
      <span style={at(890)} className={cx(css.b5, css.inPop, "grid size-12 place-items-center rounded-full bg-background-primary text-label-2 font-semibold text-brand-hover shadow-layered-md")}>5</span>
      <span style={at(980)} className={cx(css.b6, css.inPop, "size-10 place-items-center rounded-full bg-background-primary text-label-3 font-semibold text-brand-hover shadow-layered-md")}>6</span>

      <div style={at(1080)} className={cx(css.withYou, css.inLeft, "rounded-20 bg-background-primary p-4 shadow-layered-lg")}>
        <p className="text-body-3 text-text-secondary">With you</p>
        <div className="flex items-center gap-2.5 pt-1">
          <span className="grid size-9 place-items-center rounded-full bg-accent-yellow-base text-label-2 font-semibold">4</span>
          <span className="text-label-2 font-medium">Rahima Begum</span>
        </div>
        <span className="mt-3 flex h-11 items-center justify-center rounded-control bg-brand-base text-label-3 font-medium text-text-on-brand">Call next</span>
      </div>

      <div style={at(1180)} className={cx(css.booked, css.inRight, "rounded-20 bg-background-primary p-4 shadow-layered-lg")}>
        <Dot tone="success">Booked online</Dot>
        <p className="pt-2.5 text-label-2 font-medium">Moyna Begum</p>
        <p className="pt-1 text-body-3 text-text-secondary">Tomorrow, serial 6</p>
      </div>

      <div style={at(1280)} className={cx(css.collected, css.inRight, "flex-col rounded-20 bg-background-primary p-4 shadow-layered-lg")}>
        <p className="text-body-3 text-text-secondary">Collected today</p>
        <p className="pt-1 text-h3 font-semibold">৳13,400</p>
        <div className="flex h-[42px] items-end gap-1.5 pt-2.5" aria-hidden>
          {[12.8, 19.83, 15.36, 24.94, 18.55].map((h, i) => (
            <span key={h} className={cx(css.inBar, "flex-1 rounded-4 bg-accent-sky-light")} style={{ height: h, ...at(1440 + i * 60) }} />
          ))}
          <span style={at(1740)} className={cx(css.inBar, "h-8 flex-1 rounded-4 bg-brand-base")} />
        </div>
      </div>
    </div>
  );
}

function Stats() {
  return (
    <section aria-labelledby="ready-title" className={cx(GUTTER, "py-14 md:py-20")}>
      <div className={cx(WRAP, "grid gap-8 xl:grid-cols-[578.27fr_525.72fr] xl:gap-12")}>
        <div>
          <h2 id="ready-title" className="text-title-2 font-semibold">Ready for your next session</h2>
          <p className="max-w-[404px] pt-3 text-body-1 text-text-secondary">
            Nothing to install at the chamber, and nothing to pay until you need more.
          </p>
        </div>
        <ul className="grid grid-cols-3 gap-3 md:gap-6">
          {STATS.map(([value, label]) => (
            <li key={value} className="flex flex-col gap-2">
              <span className="whitespace-nowrap text-h3 font-semibold md:text-title-2">{value}</span>
              <span className="text-body-1 text-text-secondary">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-16 md:px-3">
      <div className={cx(GUTTER, "rounded-24 bg-background-hover py-14 md:py-20")}>
        <div className={cx(WRAP, "grid gap-8 xl:grid-cols-[368px_736px] xl:gap-12")}>
          <div className="flex flex-col items-start justify-between gap-8">
            <div>
              <h2 id="features-title" className="text-title-2 font-semibold">Built for one doctor and one chamber</h2>
              <p className="pt-4 text-body-1 text-text-secondary">
                You don&apos;t need a front desk, a computer or a steady connection. Your phone is enough to run the whole session.
              </p>
            </div>
            <a
              href="#getting-started"
              className="inline-flex h-12 items-center gap-2 rounded-control border border-border-secondary px-6 text-body-2 font-medium text-text-secondary hover:bg-background-primary"
            >
              See how to start
              <Svg src="icon-arrow-down.svg" w={16} h={16} />
            </a>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex flex-col gap-14 rounded-24 bg-background-primary p-6 xl:min-h-[250px]">
                <span className={cx("grid size-12 place-items-center rounded-12", f.tile)}>
                  <Svg src={f.icon} w={24} h={24} />
                </span>
                <div>
                  <h3 className="text-h4 font-semibold">{f.title}</h3>
                  <p className="pt-2 text-body-1 text-text-secondary">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function RowText({ title, body, chips }: { title: string; body: string; chips: string[] }) {
  return (
    <div className="xl:self-center">
      <h3 className="text-h3 font-semibold md:text-title-3">{title}</h3>
      <p className="max-w-[484.5px] pt-3 text-body-1 text-text-secondary">{body}</p>
      <div className="flex flex-wrap gap-2 pt-5">
        {chips.map((c) => <Chip key={c}>{c}</Chip>)}
      </div>
    </div>
  );
}

/** Coloured panel holding one white sample card (rows 2–4 of the showcase). */
function Panel({ wash, label, first, children }: { wash: string; label: string; first?: boolean; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className={cx(wash, "grid place-items-center overflow-hidden rounded-24 p-4 md:p-8 xl:h-[460px]", first && "xl:order-first")}>
      <div className="w-full max-w-[400px]">{children}</div>
    </div>
  );
}

function Showcase() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className={cx(GUTTER, "scroll-mt-16 py-14 md:py-24")}>
      <div className={WRAP}>
        <h2 id="how-title" className="max-w-[528px] text-title-2 font-semibold">From the first booking to closing the day</h2>

        <div className="flex flex-col gap-14 pt-10 md:gap-20 md:pt-14">
          {/* 1. Booking */}
          <div className="grid gap-6 xl:grid-cols-2 xl:gap-20">
            <RowText
              title="Patients book themselves"
              body="Your own page shows your hours, fees and free places. Patients pick a time and book without calling or making an account."
              chips={["Today to 30 days ahead", "Your own link and QR code"]}
            />
            <div
              role="img"
              aria-label="A patient booking on their phone, and the serial they get: 8 on Sunday 27 December"
              className="relative h-[420px] overflow-hidden rounded-24 md:h-[460px] xl:order-first"
            >
              <Image src={`${A}/showcase-booking.jpg`} fill alt="" sizes="(min-width: 1280px) 536px, 100vw" className="object-cover" />
              <div className="absolute right-4 top-4 w-[168px] rounded-20 bg-background-primary p-4 shadow-layered-lg md:right-6 md:top-6 md:w-[200px]">
                <Dot tone="success">Booked</Dot>
                <p className="pt-3 text-body-3 text-text-secondary">Your serial</p>
                <p className="text-title-2 font-semibold">8</p>
                <p className="mt-2 border-t border-border-tertiary pt-2.5 text-label-3 font-medium">Sunday, 27 December</p>
                <p className="pt-1 text-body-3 text-text-secondary">5:00 PM to 9:00 PM</p>
              </div>
            </div>
          </div>

          {/* 2. Today's list */}
          <div className="grid gap-6 xl:grid-cols-2 xl:gap-20">
            <RowText
              title="Call the next patient, or anyone"
              body="Online bookings, phone bookings and walk-ins sit in one list. If someone isn't there when you call, they go back to waiting."
              chips={["Walk-ins included", "Emergencies go first"]}
            />
            <Panel wash={css.blueWash} label="A patient list where serial 2 didn't come, serial 3 is with the doctor, and serial 4 can be called next">
              <div className="rounded-20 bg-background-primary p-6 shadow-layered-lg">
                <p className="pb-4 text-h5 font-semibold">Today&apos;s list</p>
                {[
                  { n: 1, name: "Abdul Karim", kind: "Follow-up", end: <Dot tone="success">Done</Dot> },
                  { n: 2, name: "Shirin Sultana", kind: "First visit", end: <Dot tone="error">No-show</Dot> },
                  { n: 3, name: "Rafiq Islam", kind: "First visit", end: <Dot tone="info">With you</Dot> },
                  { n: 4, name: "Moyna Begum", kind: "Walk-in", end: <span className="flex h-8 items-center rounded-control bg-brand-subtle px-3.5 text-label-3 font-medium text-brand-hover">Call</span> },
                ].map((r) => (
                  <div key={r.n} className="flex h-[59px] items-center gap-3 border-t border-border-tertiary py-3">
                    <span className="w-5 text-h6 font-semibold">{r.n}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-label-3 font-medium">{r.name}</span>
                      <span className="block pt-0.5 text-body-3 text-text-secondary">{r.kind}</span>
                    </span>
                    {r.end}
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          {/* 3. Prescription */}
          <div className="grid gap-6 xl:grid-cols-2 xl:gap-20">
            <RowText
              title="Prescriptions in a few taps"
              body="Repeat the last one, start from a saved set or type a new one. It prints with your own header, and the dosing is in Bangla."
              chips={["Allergy warnings", "Print again any time"]}
            />
            <Panel first wash={css.yellowWash} label="A printed prescription with the doctor's own header and dosing in Bangla">
              <div className="rounded-4 bg-background-primary p-6 shadow-layered-lg">
                <div className="border-b-2 border-brand-base pb-3">
                  <p className="text-h5 font-bold text-brand-hover">Dr. Farhana Karim</p>
                  <p className="pt-0.5 text-body-3">MBBS, FCPS (Medicine)</p>
                  <p className="text-body-3 text-text-secondary">Karim Chamber, Dhanmondi</p>
                </div>
                <div className="flex justify-between border-b border-border-tertiary py-2.5 text-body-3">
                  <span>Rahima Begum, 52</span>
                  <span>27 Dec 2026</span>
                </div>
                <p className="pt-4 text-h4 font-semibold" aria-hidden>℞</p>
                <div className="flex flex-col gap-4 pt-2">
                  {[
                    ["Paracetamol 500 mg", "১ + ১ + ১", "খাবারের পরে, ৫ দিন"],
                    ["Cetirizine 10 mg", "০ + ০ + ১", "রাতে, ৭ দিন"],
                    ["Omeprazole 20 mg", "১ + ০ + ১", "খাবারের আগে, ১৪ দিন"],
                  ].map(([name, dose, when]) => (
                    <div key={name}>
                      <p className="text-label-3 font-medium">{name}</p>
                      <p lang="bn" className="flex gap-4 pt-1 text-body-2">
                        <span className="w-[59px] shrink-0">{dose}</span>
                        <span className="text-text-secondary">{when}</span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </Panel>
          </div>

          {/* 4. Fees */}
          <div className="grid gap-6 xl:grid-cols-2 xl:gap-20">
            <RowText
              title="Fees that add up"
              body="Record each fee when it's paid at the chamber. When you close the day, you see what was collected and what's still owed."
              chips={["Daily summary", "Monthly report"]}
            />
            <Panel wash={css.tealWash} label="A day's summary: 20 patients seen, 14,200 taka in fees, 13,400 collected and 800 still to collect">
              <div className="rounded-20 bg-background-primary p-6 shadow-layered-lg">
                <div className="flex items-center justify-between">
                  <p className="text-h5 font-semibold">Day summary</p>
                  <span className="flex items-center gap-1 text-label-3 font-medium text-text-secondary">
                    27 December
                    <Svg src="icon-chevron-down.svg" w={16} h={16} />
                  </span>
                </div>
                <p className="pt-5 text-body-2 text-text-secondary">Collected</p>
                <p className="text-title-2 font-semibold">৳13,400</p>
                <dl className="mt-4 border-t border-border-tertiary text-body-2">
                  {[
                    ["14 first visits", "৳11,200"],
                    ["6 follow-ups", "৳3,000"],
                    ["Total fees", "৳14,200"],
                    ["Still to collect", "৳800"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-border-tertiary py-3 last:border-b-0">
                      <dt className="text-text-secondary">{k}</dt>
                      <dd className="font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Panel>
          </div>
        </div>

        <p className="pt-8 text-body-2 text-text-secondary">Names, fees and prescriptions shown are examples.</p>
      </div>
    </section>
  );
}

function Steps() {
  return (
    <section id="getting-started" aria-labelledby="steps-title" className="scroll-mt-16 md:px-3">
      <div className={cx(GUTTER, "rounded-24 bg-background-hover py-14 md:py-20")}>
        <div className={WRAP}>
          <h2 id="steps-title" className="text-title-2 font-semibold">Four steps to your first booking</h2>
          <ol className="grid gap-3 pt-8 md:grid-cols-2 md:pt-12 xl:grid-cols-4">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="flex flex-col gap-8 rounded-24 bg-background-primary p-6 xl:min-h-[270px]">
                <span className="grid size-12 place-items-center rounded-12 bg-brand-subtle text-h4 font-semibold text-brand-hover" aria-hidden>
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-h4 font-semibold">{title}</h3>
                  <p className="pt-2 text-body-1 text-text-secondary">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className={cx(GUTTER, "scroll-mt-16 py-14 md:py-24")}>
      <div className={WRAP}>
        <h2 id="pricing-title" className="text-title-2 font-semibold">Start free, pay when you grow</h2>
        <p className="max-w-[566px] pt-4 text-body-1 text-text-secondary">
          Every plan has the same features. What changes is how many appointments you can have in a month.
        </p>

        <ul className="grid gap-3 pt-8 md:pt-12 lg:grid-cols-3">
          {PLANS.map((p) => (
            <li key={p.name} className="rounded-24 bg-brand-subtle p-6 md:p-8">
              <h3 className="text-h4 font-semibold">{p.name}</h3>
              <p className="flex flex-wrap items-baseline gap-x-2 pt-4">
                <span className="text-title-2 font-semibold">{p.price}</span>
                <span className="text-body-1 text-text-secondary">{p.unit}</span>
              </p>
              <p className="pt-1 text-body-2 text-text-secondary">{p.alt}</p>
              <p className="pt-5 text-h6 font-semibold">{p.limit}</p>
              <p className="pt-1 text-body-1 text-text-secondary">{p.fit}</p>
            </li>
          ))}
        </ul>

        <div className="grid gap-8 pt-8 xl:grid-cols-[736px_368px] xl:items-end xl:gap-12">
          <ul className="grid gap-3 md:grid-cols-2">
            {INCLUDED.map((item) => (
              <li key={item} className="flex gap-3 text-body-1">
                <Svg src="icon-check.svg" w={20} h={20} className="mt-px" />
                {item}
              </li>
            ))}
          </ul>
          <ButtonLink
            href={SIGN_UP}
            size="lg"
            className="w-full font-medium md:w-auto xl:justify-self-end"
            rightIcon={<Svg src="icon-arrow-right-white.svg" w={16} h={16} />}
          >
            Start free
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section id="questions" aria-labelledby="faq-title" className="scroll-mt-16 md:px-3">
      <div className={cx(GUTTER, "rounded-24 bg-background-hover py-14 md:py-20")}>
        <div className={cx(WRAP, "grid gap-8 xl:grid-cols-[368px_736px] xl:gap-12")}>
          <h2 id="faq-title" className="max-w-[368px] text-title-2 font-semibold">Questions doctors ask</h2>
          <div className="flex flex-col gap-3">
            {QUESTIONS.map(([q, a], i) => (
              <details key={q} className={css.faq} open={i === 0}>
                <summary className="flex cursor-pointer items-start gap-2.5 rounded-[inherit] p-3.5 text-body-2 font-medium focus-visible:shadow-focus-brand focus-visible:outline-none">
                  <span className="flex-1">{q}</span>
                  <Svg src="faq-plus.svg" w={20} h={20} className={css.plus} />
                  <Svg src="faq-minus.svg" w={20} h={20} className={css.minus} />
                </summary>
                <p className="-mt-2 max-w-[574px] pb-3.5 pl-3.5 pr-11 text-body-2 text-text-secondary">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section aria-labelledby="cta-title" className="pt-3 md:px-3">
      <div className={cx(css.ctaBg, GUTTER, "overflow-hidden pb-8 md:rounded-24")}>
        <div className={cx(WRAP, "grid gap-10 pt-12 xl:h-[488px] xl:grid-cols-[556px_556px]")}>
          <div className="xl:self-center xl:pb-10">
            <h2 id="cta-title" className="max-w-[556px] text-title-2 font-semibold text-text-inverted md:text-title-1">Try it at your next session</h2>
            <p className="pt-4 text-h5 font-normal text-text-inverted">Free for up to 30 appointments a month. No payment needed.</p>
            <StartFreeOnBlue className="mt-8 w-full md:w-auto" />
          </div>
          <Image
            src={`${A}/cta-doctor.png`}
            width={1037}
            height={1400}
            alt=""
            sizes="(min-width: 1280px) 326px, 260px"
            className="h-auto w-[260px] self-end justify-self-start xl:h-[440px] xl:w-[325.92px] xl:object-cover"
          />
        </div>

        <footer className={cx(WRAP, "flex flex-col gap-6 border-t border-white/25 pt-8 md:flex-row md:items-center md:justify-between")}>
          <WhiteLogo />
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 md:flex">
            {[...NAV, ["Sign in", SIGN_IN] as const].map(([label, href]) =>
              href.startsWith("#") ? (
                <a key={href} href={href} className="flex h-11 items-center text-label-3 font-medium text-text-inverted hover:underline">{label}</a>
              ) : (
                <Link key={href} href={href} className="flex h-11 items-center text-label-3 font-medium text-text-inverted hover:underline">{label}</Link>
              ),
            )}
          </nav>
        </footer>
      </div>
    </section>
  );
}
