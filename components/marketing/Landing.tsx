// Home page for doctors. The product is a chamber's queue and prescription pad,
// so the page shows those, filled in with one sample patient.
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ds";
import { Barcode } from "@/components/doctor/Barcode";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import css from "./landing.module.css";

const WRAP = "mx-auto w-full max-w-6xl px-4 md:px-6";
const SIGN_UP = "/admin/register";

const NAV = [["How a visit works", "#visit"], ["Features", "#features"], ["Pricing", "#pricing"], ["Questions", "#questions"]];

const MEDICINES = [
  { name: "Naproxen 500 mg", dose: "1+0+1", when: "After food", days: "14 days" },
  { name: "Esomeprazole 20 mg", dose: "1+0+1", when: "Before food", days: "14 days" },
  { name: "Pregabalin 75 mg", dose: "0+0+1", when: "At bedtime", days: "1 month" },
];

const QUEUE = [
  { n: 4, name: "Abdul Karim", state: "Done" },
  { n: 5, name: "Rahima Begum", state: "With you" },
  { n: 6, name: "Nusrat Jahan", state: "Waiting" },
  { n: 7, name: "Tanvir Hasan", state: "Waiting" },
  { n: 8, name: "Shirin Akter", state: "Booked, 11:20 AM" },
];

const FEATURES = [
  ["Your own booking page", "Patients open one link, see your real free times and get a serial number. They don't need an account."],
  ["Allergies in view", "A patient's allergies stay beside the prescription the whole time you write."],
  ["Every past visit", "Earlier prescriptions sit next to the new one. Repeat a medicine with one tap."],
  ["Find anyone", "Scan the barcode, or type a Patient ID, name or phone number."],
  ["Reports", "Patients seen, fees, no-shows and the diagnoses you make most, for the last week, month, quarter or year."],
  ["Family records", "A parent can keep their children's prescriptions in one account."],
  ["Any phone or computer", "Open it in the browser, or install it like an app. There is nothing to set up at the chamber."],
  ["Your patients stay yours", "Each doctor sees only their own clinic's patient list, visits and reports."],
];

const PLANS = [
  { name: "Free", price: "$0", note: "For trying it with real patients", points: ["30 appointments a month", "Booking page and serial numbers", "Digital prescriptions", "Patient portal"] },
  { name: "Starter", price: "$9", note: "For a chamber with regular hours", points: ["200 appointments a month", "500 patient records", "Everything in Free"] },
  { name: "Pro", price: "$29", note: "For a full daily list", points: ["Unlimited appointments", "Unlimited patients", "Everything in Starter"] },
];

const QUESTIONS = [
  ["Do my patients need to install anything?", "No. They open your link, choose a time and get a serial number. An account is optional and lets them keep their prescriptions."],
  ["Does the AI write the prescription?", "No. It suggests, and you decide. Nothing goes on the prescription until you tap it. You can leave the AI off and everything else works the same."],
  ["What does the AI cost?", "You connect your own key from Google Gemini, Claude or an OpenAI-compatible service, and pay that company directly. Some of them have a free tier. You can add a second key for when the first one is busy."],
  ["Can other doctors see my patients?", "No. Another doctor on BookMyDoc can't open your patient list, visits or reports. Patients see their own records from every doctor they visit."],
  ["I use a paper pad. Can I still print?", "Yes. Print the prescription, or save it as a PDF. It carries the Patient ID as a barcode, so the next visit starts with one scan."],
];

export function Landing() {
  return (
    <div className="bg-background-primary text-text-primary">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-8 focus:bg-background-primary focus:px-4 focus:py-3">Skip to content</a>

      <header className="sticky top-0 z-30 border-b border-border-tertiary bg-background-primary">
        <div className={cx(WRAP, "flex h-16 items-center justify-between gap-4")}>
          <Link href="/" aria-label="BookMyDoc home"><Logo size={24} /></Link>
          <nav aria-label="Page sections" className="hidden gap-7 text-label-3 text-text-secondary lg:flex">
            {NAV.map(([label, href]) => <a key={href} href={href} className="py-3 hover:text-text-primary">{label}</a>)}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <ButtonLink href="/login" size="sm" variant="ghost">Sign in</ButtonLink>
            <ButtonLink href={SIGN_UP} size="sm" className="max-sm:hidden">Start free</ButtonLink>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="overflow-hidden bg-background-secondary">
          <div className={cx(WRAP, "grid items-center gap-12 pt-14 pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14 lg:pt-20 lg:pb-24")}>
            <div>
              <h1 className="text-title-1 font-semibold text-balance">Run your chamber from one screen</h1>
              <p className="mt-6 max-w-[46ch] text-h5 font-normal text-text-secondary">
                Patients book their own time. You see who is next, write the prescription and print it, without leaving the page.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href={SIGN_UP} size="lg">Start free</ButtonLink>
                <ButtonLink href="#visit" size="lg" variant="secondary">See how a visit works</ButtonLink>
              </div>
              <p className="mt-5 text-body-2 text-text-secondary">Free for 30 appointments a month. No card needed.</p>
            </div>
            <HeroSheet />
          </div>
        </section>

        <section id="visit" aria-labelledby="visit-h" className="scroll-mt-16">
          <div className={cx(WRAP, "py-20 lg:py-28")}>
            <h2 id="visit-h" className="max-w-[18ch] text-title-2 font-semibold text-balance">One visit, from booking to printout</h2>
            <ol className="mt-12 lg:mt-16">
              <Step n={1} title="The patient picks a time" body="They open your page on their phone and see only the times you really have free. Two people can't take the same one.">
                <div className="grid max-w-sm grid-cols-3 gap-2" aria-hidden>
                  {["10:00 AM", "10:20 AM", "10:40 AM", "11:00 AM", "11:20 AM", "11:40 AM"].map((t, i) => (
                    <span key={t} className={cx("grid h-11 place-items-center rounded-12 border text-label-3 font-medium tabular-nums", i === 2 ? "border-brand-base bg-brand-subtle text-text-brand" : i === 0 || i === 3 ? "border-transparent bg-background-secondary text-text-tertiary line-through" : "border-border-secondary")}>{t}</span>
                  ))}
                </div>
              </Step>
              <Step n={2} title="The front desk scans the prescription" body="The barcode from the last visit opens the patient straight away. First visit, or no paper? Type the name, phone number or Patient ID.">
                <div className="flex max-w-sm items-center justify-between gap-4 rounded-12 border border-border-secondary px-4 py-3">
                  <span>
                    <span className="block text-label-2 font-medium">Rahima Begum</span>
                    <span className="mt-1 block text-body-2 text-text-secondary">46, female, P100231</span>
                  </span>
                  <Barcode value="P100231" height={34} width={1.1} className="max-w-32 shrink-0" />
                </div>
              </Step>
              <Step n={3} title="You write the prescription" body="Type a few letters and your usual medicines come first, with the dose you normally give. If you turn the AI on, it suggests a diagnosis, tests or medicines. Tap one to add it.">
                <div className="max-w-sm" aria-hidden>
                  <p className="mb-2 text-body-2 text-text-secondary">Suggested tests</p>
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-base px-4 text-label-3 font-medium text-text-on-brand"><Check size={16} /> X-ray L/S spine</span>
                    {["Serum uric acid", "CBC with ESR"].map((t) => <span key={t} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border-secondary px-4 text-label-3 font-medium"><Plus size={16} /> {t}</span>)}
                  </div>
                </div>
              </Step>
              <Step n={4} title="Print, and the next patient is up" body="One button saves and prints. The fee is recorded, the visit is marked done, and the next serial is waiting in the list. Patients with an account find the same prescription on their phone." last>
                <div className="max-w-sm divide-y divide-border-tertiary rounded-12 border border-border-secondary" aria-hidden>
                  <p className="flex items-center justify-between gap-4 px-4 py-3 text-label-3"><span className="flex gap-3"><b className="font-semibold tabular-nums">5</b> Rahima Begum</span><span className="text-text-secondary">Done, ৳800</span></p>
                  <p className="flex items-center justify-between gap-4 bg-brand-subtle px-4 py-3 text-label-3 font-medium"><span className="flex gap-3"><b className="font-semibold tabular-nums text-text-brand">6</b> Nusrat Jahan</span><span className="text-text-brand">With you</span></p>
                </div>
              </Step>
            </ol>
          </div>
        </section>

        <section id="features" aria-labelledby="features-h" className="scroll-mt-16 border-t border-border-tertiary">
          <div className={cx(WRAP, "grid gap-12 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:py-28")}>
            <h2 id="features-h" className="text-title-3 font-semibold text-balance lg:max-w-[12ch]">What else is in it</h2>
            <dl className="grid gap-x-12 gap-y-9 sm:grid-cols-2">
              {FEATURES.map(([title, body]) => (
                <div key={title}>
                  <dt className="text-h5 font-semibold">{title}</dt>
                  <dd className="mt-2 text-body-1 text-text-secondary">{body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-h" className="scroll-mt-16 bg-background-secondary">
          <div className={cx(WRAP, "py-20 lg:py-28")}>
            <h2 id="pricing-h" className="text-title-3 font-semibold">Pricing</h2>
            <p className="mt-3 max-w-[56ch] text-body-1 text-text-secondary">Start on Free. Move up when your list grows. Prices are per doctor, per month.</p>
            <div className="mt-10 grid divide-y divide-border-tertiary overflow-hidden rounded-20 border border-border-tertiary bg-background-primary lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              {PLANS.map((p) => (
                <section key={p.name} aria-label={`${p.name} plan`} className="p-6 lg:p-8">
                  <h3 className="text-h5 font-semibold">{p.name}</h3>
                  <p className="mt-4 text-title-2 font-semibold tabular-nums">{p.price}</p>
                  <p className="mt-2 text-body-2 text-text-secondary">{p.note}</p>
                  <ul className="mt-6 space-y-3 text-body-1">
                    {p.points.map((x) => <li key={x} className="flex gap-2.5"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-text-brand" /> {x}</li>)}
                  </ul>
                </section>
              ))}
            </div>
            <ButtonLink href={SIGN_UP} size="lg" className="mt-8 max-sm:w-full">Start free</ButtonLink>
          </div>
        </section>

        <section id="questions" aria-labelledby="questions-h" className="scroll-mt-16">
          <div className={cx(WRAP, "grid gap-8 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12 lg:py-28")}>
            <h2 id="questions-h" className="text-title-3 font-semibold text-balance lg:max-w-[12ch]">Questions doctors ask</h2>
            <div className="divide-y divide-border-tertiary border-y border-border-tertiary">
              {QUESTIONS.map(([q, a]) => (
                <details key={q} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-h6 font-medium [&::-webkit-details-marker]:hidden">
                    {q}
                    <Plus size={20} aria-hidden className="shrink-0 text-text-secondary transition-transform group-open:rotate-45 motion-reduce:transition-none" />
                  </summary>
                  <p className="max-w-[68ch] pb-6 text-body-1 text-text-secondary">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="start-h" className="bg-background-dark-strong text-text-inverted">
          <div className={cx(WRAP, "flex flex-col items-start justify-between gap-8 py-16 lg:flex-row lg:items-center lg:py-20")}>
            <h2 id="start-h" className="max-w-[22ch] text-title-3 font-semibold text-balance">Open your booking page today and share the link</h2>
            <ButtonLink href={SIGN_UP} size="lg">Start free</ButtonLink>
          </div>
        </section>
      </main>

      <footer>
        <div className={cx(WRAP, "flex flex-col gap-6 py-10 text-body-2 text-text-secondary md:flex-row md:items-center md:justify-between")}>
          <Logo size={20} />
          <p>Are you a patient? <Link href="/login?next=/patient" className="font-medium text-text-brand underline-offset-4 hover:underline">Sign in to see your prescriptions</Link></p>
          <a href="mailto:support@bookmydoc.online" className="underline-offset-4 hover:underline">support@bookmydoc.online</a>
        </div>
      </footer>
    </div>
  );
}

function Step({ n, title, body, last, children }: { n: number; title: string; body: string; last?: boolean; children?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-5 lg:gap-x-8">
      <div className="flex flex-col items-center" aria-hidden>
        <span className="grid size-10 place-items-center rounded-full border border-border-secondary text-label-2 font-semibold tabular-nums">{n}</span>
        {!last && <span className="w-px flex-1 bg-border-tertiary" />}
      </div>
      <div className={cx("grid gap-6 pt-1.5 lg:grid-cols-2 lg:gap-16", !last && "pb-14 lg:pb-16")}>
        <div>
          <h3 className="text-h3 font-semibold">{title}</h3>
          <p className="mt-3 max-w-[52ch] text-body-1 text-text-secondary">{body}</p>
        </div>
        {children && <div className="lg:pt-1">{children}</div>}
      </div>
    </li>
  );
}

/** Today's queue with the open patient's prescription lying on top of it. */
function HeroSheet() {
  const line = (i: number) => ({ "--i": i }) as React.CSSProperties;
  return (
    <figure className="relative lg:pl-10">
      <div className="grid sm:grid-cols-[210px_minmax(0,1fr)]">
        <div className="self-start rounded-16 border border-border-tertiary bg-background-primary p-4 pb-6 max-sm:hidden">
          <p className="text-label-3 font-semibold">Today</p>
          <ul className="mt-3 space-y-1">
            {QUEUE.map((q) => (
              <li key={q.n} className={cx("flex items-center gap-3 rounded-8 px-2 py-2", q.n === 5 && "bg-brand-subtle")}>
                <span className={cx("w-4 text-label-3 font-semibold tabular-nums", q.n === 5 ? "text-text-brand" : "text-text-secondary")}>{q.n}</span>
                <span className="min-w-0">
                  <span className="block truncate text-label-3 font-medium">{q.name}</span>
                  <span className="mt-0.5 block text-body-3 text-text-secondary">{q.state}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative border border-border-tertiary bg-background-primary p-6 shadow-layered-lg sm:-ml-8 sm:mt-10 sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-border-primary pb-4">
            <div>
              <p className="text-h6 font-semibold">Rahima Begum</p>
              <p className="mt-0.5 text-body-3 text-text-secondary">46, female</p>
            </div>
            <div className="text-right">
              <Barcode value="P100231" height={28} width={1} className="ml-auto max-w-full" />
              <p className="mt-1 text-body-3 tabular-nums text-text-secondary">P100231</p>
            </div>
          </div>
          <dl className="mt-4 space-y-3 text-body-2">
            <div className={css.line} style={line(0)}><dt className="text-body-3 text-text-secondary">Complaint</dt><dd className="font-medium">Low back pain for two weeks</dd></div>
            <div className={css.line} style={line(1)}><dt className="text-body-3 text-text-secondary">Diagnosis</dt><dd className="font-medium">Lumbar spondylosis</dd></div>
          </dl>
          <p aria-hidden className="mt-5 text-h2 font-semibold">℞</p>
          <ol className="mt-2 space-y-3">
            {MEDICINES.map((m, i) => (
              <li key={m.name} className={cx(css.line, "border-b border-border-tertiary pb-3")} style={line(i + 2)}>
                <p className="text-label-2 font-medium">{m.name}</p>
                <p className="mt-1.5 flex gap-5 text-body-2 text-text-secondary"><span className="font-medium tabular-nums text-text-primary">{m.dose}</span><span>{m.when}</span><span className="ml-auto">{m.days}</span></p>
              </li>
            ))}
          </ol>
          <p className={cx(css.line, "mt-4 text-body-2")} style={line(5)}>Come back in two weeks with the X‑ray.</p>
        </div>
      </div>
      <figcaption className="mt-4 text-body-3 text-text-secondary sm:text-right">Sample patients, not real people.</figcaption>
    </figure>
  );
}
