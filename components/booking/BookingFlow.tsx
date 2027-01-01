"use client";
// Booking in three steps (Patient journey 4.2–4.16): choose a day and time,
// give the patient's details, check and book. Every refusal says what to do
// next: another time the same day, the closest free day, or the chamber phone.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Phone } from "lucide-react";
import { Alert, Button, ButtonLink, Checkbox, PhoneInput, RadioGroup, SegmentedControl, TextArea, TextInput } from "@/components/ds";
import { PhoneCode } from "@/components/auth/PhoneCode";
import { say } from "@/components/patient/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import type { Fee } from "@/lib/fees";
import { ageSexLabel, digits, longDate, minutesOf, monthName, phoneText, taka, time } from "@/lib/i18n";
import type { DayAvailability } from "@/lib/booking/slots";
import { closestFree, DayPicker, freeSlots, Stepper, TimeGrid, useDaySlots } from "./parts";

export type BookPerson = { id: string; name: string; phone: string; age: number | null; gender: string | null; self: boolean };
type BookDoctor = {
  id: string; slug: string; name: string; specialty: string; chamber: string | null; address: string | null; phone: string | null;
  fees: Fee[]; online: boolean; online_pay: { number: string; method: string | null } | null;
};
type Problem =
  | { kind: "taken"; gone: string }
  | { kind: "network" }
  | { kind: "too-many" }
  | { kind: "other"; text: string };
type Done = { serial_number: number; date: string; time_slot: string; visit_type: string };

const MOBILE = /^01[3-9]\d{8}$/;
const cleanPhone = (v: string) => v.replace(/\D/g, "").replace(/^880(?=1)/, "0");

export function BookingFlow({ doctor, today, days, closed, fullMonths, people, initialDate, initialTime }: {
  doctor: BookDoctor;
  today: string;
  days: DayAvailability[];
  closed: "paused" | null;
  fullMonths: { month: string; reopens: string }[];
  people: BookPerson[] | null;
  initialDate: string | null;
  initialTime: string | null;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const first = closestFree(days, null);
  const [step, setStep] = useState<1 | 2 | 3>(initialDate && initialTime ? 2 : 1);
  const [date, setDate] = useState<string | null>(initialDate ?? first?.date ?? null);
  const [slot, setSlot] = useState<string | null>(initialTime);
  const [version, setVersion] = useState(0);
  const day = useDaySlots(doctor.id, closed ? null : date, version);

  const self = people?.find((p) => p.self) ?? people?.[0] ?? null;
  const fees = doctor.fees;
  const [f, setF] = useState({
    personId: self?.id ?? "",
    name: "", age: "", sex: "", phone: "",
    feeId: fees.length === 1 ? fees[0].id : "",
    where: "chamber" as "chamber" | "online",
    problem: "", keep: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [asking, setAsking] = useState(false);
  const [codeError, setCodeError] = useState("");

  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [step, done]);

  const session = day.data?.slots.find((s) => s.slot === slot)?.session ?? 1;
  const serial = day.data?.sessions.find((s) => s.n === session)?.next_serial ?? null;
  const person = people?.find((p) => p.id === f.personId) ?? null;
  const fee = fees.find((x) => x.id === f.feeId) ?? (fees.length === 1 ? fees[0] : null);
  const back = (to: 1 | 2) => () => { setProblem(null); setStep(to); };

  // After "someone just took that time": the next free time that day, or the closest day.
  const free = freeSlots(day.data);
  const nextSameDay = problem?.kind === "taken" && !day.loading
    ? free.find((s) => minutesOf(s.slot) > minutesOf(problem.gone)) ?? free[0] ?? null
    : null;
  const nextDay = problem?.kind === "taken" && !day.loading && !nextSameDay ? closestFree(days, date) : null;

  const fullNotes = useMemo(() => fullMonths.filter((m) => days.some((d) => d.date.startsWith(m.month))), [fullMonths, days]);

  if (closed === "paused") return <Closed title={t("Not taking new bookings right now", "এখন নতুন বুকিং নেওয়া হচ্ছে না")} text={doctor.phone ? t(`Call the chamber on ${phoneText(doctor.phone)} to ask when booking opens again.`, `কবে বুকিং খুলবে জানতে চেম্বারে ${phoneText(doctor.phone)} নম্বরে ফোন করুন।`) : t("Ask the chamber when booking opens again.", "কবে বুকিং খুলবে চেম্বারে জিজ্ঞেস করুন।")} doctor={doctor} />;
  if (!first) return <Closed title={t("Every time is taken for the next 30 days", "আগামী ৩০ দিনের সব সময় বুক হয়ে গেছে")} text={t("The chamber can tell you if someone cancels.", "কেউ বাতিল করলে চেম্বার আপনাকে জানাতে পারবে।")} doctor={doctor} />;
  if (done) return <Booked done={done} doctor={doctor} />;

  function validate() {
    const e: Record<string, string> = {};
    if (!f.personId) {
      if (!f.name.trim()) e.name = t("Enter the patient's name.", "রোগীর নাম লিখুন।");
      if (!MOBILE.test(cleanPhone(f.phone))) e.phone = t("Enter an 11-digit mobile number, like 01712345678.", "১১ অঙ্কের মোবাইল নম্বর লিখুন, যেমন 01712345678।");
      if (f.age && !(Number(f.age) >= 0 && Number(f.age) <= 130)) e.age = t("Enter an age from 0 to 130.", "০ থেকে ১৩০ এর মধ্যে বয়স লিখুন।");
    }
    if (fees.length > 1 && !fee) e.fee = t("Choose what the visit is for.", "ভিজিটের ধরন বেছে নিন।");
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  /** False when the code was wrong; everything else is shown on the page. */
  async function confirm(code?: string): Promise<boolean> {
    if (!date || !slot) { setStep(1); return true; }
    setBusy(true);
    setCodeError("");
    setProblem(null);
    const body: Record<string, unknown> = {
      doctor_id: doctor.id, date, time_slot: slot, lang,
      service_id: fee?.id, service: fee?.name,
      visit_type: doctor.online && f.where === "online" ? "online" : "in-person",
      problem_text: f.problem, keep_health: f.keep,
    };
    if (f.personId) body.patient_id = f.personId;
    else Object.assign(body, { guest_name: f.name, guest_phone: cleanPhone(f.phone), guest_age: f.age || null, guest_gender: f.sex || null, ...(code ? { code } : {}) });
    try {
      const res = await fetch(f.personId ? "/api/appointments" : "/api/appointments/guest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.codeSent) { setAsking(true); return true; }
      if (j.code === "code") {
        if (asking) setCodeError(say(lang, j.error));
        else setProblem({ kind: "other", text: say(lang, j.error) });
        return false;
      }
      if (res.status >= 500 && asking) { setCodeError(t("Check your internet and try again. Nothing was booked.", "ইন্টারনেট দেখে আবার চেষ্টা করুন। কিছুই বুক হয়নি।")); return false; }
      setAsking(false);
      if (res.ok && j.appointment) {
        if (j.appointment.manage_token) { router.push(`/b/${j.appointment.manage_token}?new=1`); return true; }
        setDone(j.appointment);
        return true;
      }
      if (res.status >= 500) setProblem({ kind: "network" });
      else if (j.field) { setErrors({ [j.field]: j.error }); setStep(2); }
      else if (j.code === "taken" || j.code === "day-closed") { setProblem({ kind: "taken", gone: slot }); setVersion((v) => v + 1); }
      else if (j.code === "too-many") setProblem({ kind: "too-many" });
      else setProblem({ kind: "other", text: j.error || t("Couldn't book it. Try again.", "বুক করা যায়নি। আবার চেষ্টা করুন।") });
      return true;
    } catch {
      if (asking) setCodeError(t("Check your internet and try again.", "ইন্টারনেট দেখে আবার চেষ্টা করুন।"));
      else setProblem({ kind: "network" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (asking) {
    return (
      <main className="mx-auto w-full max-w-[430px] px-4 pb-16 pt-8">
        <PhoneCode phone={cleanPhone(f.phone)} button={t("Confirm booking", "বুকিং নিশ্চিত করুন")} busy={busy} error={codeError}
          onCode={(code) => confirm(code)} onAgain={() => confirm()} onChange={() => { setAsking(false); setStep(2); }} />
      </main>
    );
  }

  const header = (n: 1 | 2 | 3, title: string, backTo: React.ReactNode) => (
    <>
      {backTo}
      <div className="mt-4"><Stepper step={n} /></div>
      <h1 className="mt-5 text-h1 font-semibold text-text-primary">{title}</h1>
    </>
  );
  const backLink = (label: string, onClick?: () => void) =>
    onClick
      ? <button type="button" onClick={onClick} className="-ml-1 flex h-11 items-center gap-1 text-label-3 font-medium text-text-brand hover:underline"><ChevronLeft size={18} aria-hidden />{label}</button>
      : <Link href={`/${doctor.slug}`} className="-ml-1 flex h-11 w-fit items-center gap-1 text-label-3 font-medium text-text-brand hover:underline"><ChevronLeft size={18} aria-hidden />{label}</Link>;
  const when = date && slot ? `${time(lang, slot)}, ${longDate(lang, date)}` : "";

  return (
    <main className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-4 md:pt-8">
      {step === 1 && (
        <>
          {header(1, t("Choose a day and time", "দিন ও সময় বেছে নিন"), backLink(doctor.name))}
          <p className="mt-1 text-body-1 text-text-secondary">{[doctor.name, doctor.chamber].filter(Boolean).join(", ")}</p>

          {fullNotes.map((m) => (
            <Alert
              key={m.month}
              className="mt-4"
              status="information"
              title={t(`Online booking for ${monthName(lang, m.month + "-01")} is closed`, `${monthName(lang, m.month + "-01")} মাসের অনলাইন বুকিং বন্ধ`)}
              description={t(`Choose a day from ${longDate(lang, m.reopens)}${doctor.phone ? `, or call the chamber on ${phoneText(doctor.phone)}` : ""}.`, `${longDate(lang, m.reopens)} থেকে কোনো দিন বেছে নিন${doctor.phone ? `, বা চেম্বারে ${phoneText(doctor.phone)} নম্বরে ফোন করুন` : ""}।`)}
            />
          ))}

          <div className="mt-6"><DayPicker days={days} today={today} selected={date} onSelect={(d) => { setDate(d); setSlot(null); }} /></div>

          {date && (
            <section className="mt-8" aria-live="polite">
              <h2 className="text-h5 font-semibold text-text-primary">{longDate(lang, date)}</h2>
              <div className="mt-3">
                {day.loading ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <span key={i} aria-hidden className="block h-11 animate-pulse rounded-12 bg-background-tertiary" />)}</div>
                ) : day.error ? (
                  <Alert status="error" title={t("Couldn't load the times", "সময় দেখানো যায়নি")} description={t("Check your internet and try again.", "ইন্টারনেট দেখে আবার চেষ্টা করুন।")} action={<Button size="sm" variant="secondary" onClick={() => setVersion((v) => v + 1)}>{t("Try again", "আবার চেষ্টা করুন")}</Button>} />
                ) : day.data && freeSlots(day.data).length === 0 ? (
                  <NoTimes days={days} date={date} doctor={doctor} onGo={(d) => { setDate(d); setSlot(null); }} />
                ) : day.data ? (
                  <TimeGrid data={day.data} selected={slot} onSelect={(s) => setSlot(s)} />
                ) : null}
              </div>
            </section>
          )}

          <div className="sticky bottom-0 -mx-4 mt-8 border-t border-border-tertiary bg-background-primary/95 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:px-0 md:pb-0">
            {slot && date && (
              <p className="mb-3 text-body-2 text-text-secondary">
                <span className="font-medium text-text-primary">{when}</span>
                {serial ? t(`. Your serial will be ${serial}.`, `। আপনার সিরিয়াল হবে ${digits(lang, serial)}।`) : null}
              </p>
            )}
            <Button fullWidth disabled={!slot} onClick={() => setStep(2)}>{t("Continue", "এগিয়ে যান")}</Button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {header(2, people?.length ? t("Who is the visit for?", "কার জন্য ভিজিট?") : t("Patient details", "রোগীর তথ্য"), backLink(t("Change time", "সময় বদলান"), back(1)))}
          {when && <p className="mt-1 text-body-1 text-text-secondary">{when}</p>}

          <div className="mt-6 flex flex-col gap-5">
            {people && people.length > 0 && (
              <RadioGroup
                name="person"
                options={[
                  ...people.map((p) => ({ value: p.id, label: p.self ? t(`${p.name} (me)`, `${p.name} (আমি)`) : p.name, description: [ageSexLabel(lang, p.age, p.gender), phoneText(p.phone)].filter(Boolean).join(", ") })),
                  { value: "", label: t("Someone else", "অন্য কেউ"), description: t("Book with their name and phone number.", "তাঁর নাম ও ফোন নম্বর দিয়ে বুক করুন।") },
                ]}
                value={f.personId}
                onChange={(v) => setF({ ...f, personId: v })}
              />
            )}

            {!f.personId && (
              <div className="flex flex-col gap-4">
                <TextInput label={t("Full name", "পূর্ণ নাম")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errors.name} hint={t("The name you give at the chamber.", "চেম্বারে যে নাম বলবেন।")} autoComplete="name" required />
                <div className="grid grid-cols-[120px_minmax(0,1fr)] items-start gap-3">
                  <TextInput label={t("Age", "বয়স")} value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} inputMode="numeric" error={errors.age} optional />
                  <div>
                    <p className="mb-1.5 text-label-3 font-medium text-text-primary">{t("Sex", "লিঙ্গ")}</p>
                    <SegmentedControl
                      label={t("Sex", "লিঙ্গ")}
                      fullWidth
                      value={f.sex}
                      onChange={(v) => setF({ ...f, sex: v })}
                      segments={[{ value: "female", label: t("Female", "নারী") }, { value: "male", label: t("Male", "পুরুষ") }, { value: "other", label: t("Other", "অন্য") }]}
                    />
                  </div>
                </div>
                <PhoneInput label={t("Mobile number", "মোবাইল নম্বর")} value={f.phone} onChange={(phone) => setF({ ...f, phone })} error={errors.phone} hint={t("We text the serial and any changes to this number.", "সিরিয়াল ও যেকোনো পরিবর্তন এই নম্বরে এসএমএস করা হবে।")} required />
              </div>
            )}

            {fees.length > 1 && (
              <RadioGroup
                name="fee"
                legend={t("What is the visit for?", "কী ধরনের ভিজিট?")}
                options={fees.map((x) => ({
                  value: x.id,
                  label: x.name,
                  sublabel: x.fee !== null ? taka(lang, x.fee, { free: true }) : undefined,
                  description: x.follow_up_days ? t(`If you saw the doctor in the last ${x.follow_up_days} days.`, `গত ${digits(lang, x.follow_up_days)} দিনের মধ্যে দেখিয়ে থাকলে।`) : undefined,
                }))}
                value={f.feeId || null}
                onChange={(v) => setF({ ...f, feeId: v })}
                error={errors.fee}
              />
            )}

            {doctor.online && (
              <RadioGroup
                name="where"
                legend={t("Where?", "কোথায়?")}
                options={[
                  { value: "chamber", label: t("At the chamber", "চেম্বারে"), description: doctor.chamber ?? undefined },
                  { value: "online", label: t("Online", "অনলাইনে"), description: t("A video visit. The doctor calls you at your time.", "ভিডিও ভিজিট। আপনার সময়ে চিকিৎসক ভিডিও কল করবেন।") },
                ]}
                value={f.where}
                onChange={(v) => setF({ ...f, where: v as "chamber" | "online" })}
              />
            )}

            <TextArea label={t("What's the problem?", "সমস্যা কী?")} optional value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value })} rows={3} maxLength={2000} hint={t("Only the doctor sees this. The front desk doesn't.", "শুধু চিকিৎসক এটি দেখবেন, রিসেপশন নয়।")} />
            <Checkbox
              checked={f.keep}
              onChange={(e) => setF({ ...f, keep: e.target.checked })}
              label={t("Keep this health information in BookMyDoc", "এই স্বাস্থ্য তথ্য BookMyDoc-এ রাখুন")}
              description={t("Only the patient and this chamber can see it.", "শুধু রোগী ও এই চেম্বার দেখতে পারবে।")}
            />
            <Button fullWidth onClick={() => { if (validate()) { setProblem(null); setStep(3); } }}>{t("Check your booking", "বুকিং দেখে নিন")}</Button>
          </div>
        </>
      )}

      {step === 3 && date && slot && (
        <>
          {header(3, t("Check and book", "দেখে নিয়ে বুক করুন"), backLink(t("Change details", "তথ্য বদলান"), back(2)))}

          <div className="mt-6 rounded-20 bg-background-secondary p-5">
            <p className="text-h3 font-semibold text-text-primary">{time(lang, slot)}</p>
            <p className="mt-0.5 text-body-1 text-text-primary">{longDate(lang, date)}</p>
            {serial && <p className="mt-2 text-body-2 text-text-secondary">{t(`Your serial will be ${serial}.`, `আপনার সিরিয়াল হবে ${digits(lang, serial)}।`)}</p>}
            <button type="button" onClick={back(1)} className="mt-2 h-9 text-label-3 font-medium text-text-brand hover:underline">{t("Change time", "সময় বদলান")}</button>
          </div>

          <dl className="mt-5">
            <Row label={t("Patient", "রোগী")} value={person ? [person.name, ageSexLabel(lang, person.age, person.gender), phoneText(person.phone)].filter(Boolean).join(", ") : [f.name.trim(), ageSexLabel(lang, f.age ? Number(f.age) : null, f.sex || null), phoneText(cleanPhone(f.phone))].filter(Boolean).join(", ")} />
            {fee && <Row label={t("Visit for", "ভিজিট")} value={fee.name} />}
            {fee && fee.fee !== null && (
              <Row
                label={t("Fee", "ফি")}
                value={doctor.online && f.where === "online" && doctor.online_pay
                  ? t(`${taka(lang, fee.fee, { free: true })}, send it by ${doctor.online_pay.method === "nagad" ? "Nagad" : "bKash"} to ${phoneText(doctor.online_pay.number)} before your time`, `${taka(lang, fee.fee, { free: true })}, সময়ের আগে ${doctor.online_pay.method === "nagad" ? "নগদ" : "বিকাশ"}-এ ${phoneText(doctor.online_pay.number)} নম্বরে পাঠান`)
                  : t(`${taka(lang, fee.fee, { free: true })}, pay at the chamber`, `${taka(lang, fee.fee, { free: true })}, চেম্বারে দেবেন`)}
              />
            )}
            {doctor.online && <Row label={t("Where", "কোথায়")} value={f.where === "online" ? t("Online, video visit", "অনলাইন, ভিডিও ভিজিট") : (doctor.chamber ?? t("At the chamber", "চেম্বারে"))} />}
            <Row label={t("Doctor", "চিকিৎসক")} value={[doctor.name, doctor.specialty].join(", ")} />
          </dl>
          <button type="button" onClick={back(2)} className="mt-1 h-9 text-label-3 font-medium text-text-brand hover:underline">{t("Change details", "তথ্য বদলান")}</button>

          {problem && (
            <div className="mt-5">
              {problem.kind === "taken" && (
                day.loading ? null : nextSameDay ? (
                  <Alert status="warning" live="assertive" title={t("Someone just took that time", "এইমাত্র কেউ সময়টি নিয়ে নিয়েছেন")} description={t(`${problem.gone} is gone. ${nextSameDay.slot} is free on the same day.`, `${time(lang, problem.gone)} আর নেই। একই দিনে ${time(lang, nextSameDay.slot)} খালি আছে।`)} action={<Button size="sm" onClick={() => { setSlot(nextSameDay.slot); setProblem(null); }}>{t(`Take ${nextSameDay.slot}`, `${time(lang, nextSameDay.slot)} নিন`)}</Button>} />
                ) : (
                  <Alert status="warning" live="assertive" title={t("That day just filled up", "দিনটি এইমাত্র পূর্ণ হয়ে গেছে")} description={nextDay ? t(`The closest day with a free time is ${longDate(lang, nextDay.date)}.`, `সবচেয়ে কাছের খালি দিন ${longDate(lang, nextDay.date)}।`) : t("Call the chamber to ask about other times.", "অন্য সময়ের জন্য চেম্বারে ফোন করুন।")} action={nextDay ? <Button size="sm" onClick={() => { setDate(nextDay.date); setSlot(null); setProblem(null); setStep(1); }}>{t("Choose a time that day", "সেদিনের সময় বেছে নিন")}</Button> : undefined} />
                )
              )}
              {problem.kind === "network" && (
                <Alert status="error" live="assertive" title={t("Your booking didn't go through", "বুকিং হয়নি")} description={t("Check your internet and try again. Nothing was booked.", "ইন্টারনেট দেখে আবার চেষ্টা করুন। কিছুই বুক হয়নি।")} />
              )}
              {problem.kind === "too-many" && (
                <Alert status="warning" live="assertive" title={t("This number has 3 bookings already", "এই নম্বরে আগে থেকেই ৩টি বুকিং আছে")} description={t("That's the most one phone number can have at a time. Come to those first, or call the chamber.", "একটি নম্বরে একসাথে এর বেশি বুকিং রাখা যায় না। আগে সেগুলো শেষ করুন, বা চেম্বারে ফোন করুন।")} action={people ? <ButtonLink size="sm" variant="secondary" href="/patient">{t("See my bookings", "আমার বুকিং দেখুন")}</ButtonLink> : undefined} />
              )}
              {problem.kind === "other" && <Alert status="error" live="assertive" title={problem.text} />}
            </div>
          )}

          <Button fullWidth className="mt-6" loading={busy} onClick={() => void confirm()}>{problem?.kind === "network" ? t("Try again", "আবার চেষ্টা করুন") : t("Confirm booking", "বুকিং নিশ্চিত করুন")}</Button>
          <p className="mt-3 text-center text-body-3 text-text-secondary">{t("The chamber may call or text this number about the visit.", "এই ভিজিটের বিষয়ে চেম্বার এই নম্বরে ফোন বা এসএমএস করতে পারে।")}</p>
        </>
      )}
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border-tertiary py-3 sm:flex-row sm:justify-between sm:gap-6">
      <dt className="text-body-2 text-text-secondary">{label}</dt>
      <dd className="text-body-1 text-text-primary sm:text-right">{value}</dd>
    </div>
  );
}

function NoTimes({ days, date, doctor, onGo }: { days: DayAvailability[]; date: string; doctor: BookDoctor; onGo: (d: string) => void }) {
  const { t, lang } = useLang();
  const next = closestFree(days.filter((d) => d.date > date), null) ?? closestFree(days, date);
  return (
    <div className="rounded-16 border border-border-tertiary p-4">
      <p className="text-label-2 font-semibold text-text-primary">{t("No times left on this day", "এই দিনে আর সময় নেই")}</p>
      {next && <p className="mt-1 text-body-2 text-text-secondary">{t(`The closest day with a free time is ${longDate(lang, next.date)}.`, `সবচেয়ে কাছের খালি দিন ${longDate(lang, next.date)}।`)}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {next && <Button size="sm" onClick={() => onGo(next.date)}>{t(`Go to ${longDate(lang, next.date).split(",")[0]}`, `${longDate(lang, next.date).split(",")[0]}-এ যান`)}</Button>}
        {doctor.phone && <ButtonLink size="sm" variant="secondary" href={`tel:${doctor.phone.replace(/[^\d+]/g, "")}`} leftIcon={<Phone size={16} aria-hidden />}>{t(`Call ${phoneText(doctor.phone)}`, `${phoneText(doctor.phone)}`)}</ButtonLink>}
      </div>
    </div>
  );
}

function Closed({ title, text, doctor }: { title: string; text: string; doctor: BookDoctor }) {
  const { t } = useLang();
  return (
    <main className="mx-auto w-full max-w-[560px] px-4 py-10 md:py-16">
      <Link href={`/${doctor.slug}`} className="-ml-1 flex h-11 w-fit items-center gap-1 text-label-3 font-medium text-text-brand hover:underline"><ChevronLeft size={18} aria-hidden />{doctor.name}</Link>
      <h1 className="mt-4 text-h1 font-semibold text-text-primary">{title}</h1>
      <p className="mt-2 text-body-1 text-text-secondary">{text}</p>
      {doctor.phone && <ButtonLink href={`tel:${doctor.phone.replace(/[^\d+]/g, "")}`} className="mt-6" leftIcon={<Phone size={18} aria-hidden />}>{t("Call the chamber", "চেম্বারে ফোন করুন")}</ButtonLink>}
    </main>
  );
}

/** Before migration 012 there is no ticket page; the serial shows here. */
function Booked({ done, doctor }: { done: Done; doctor: BookDoctor }) {
  const { t, lang } = useLang();
  return (
    <main className="mx-auto w-full max-w-[560px] px-4 py-10 text-center md:py-16">
      <p className="text-body-1 text-text-secondary">{t("Booked. Your serial number is", "বুক হয়েছে। আপনার সিরিয়াল নম্বর")}</p>
      <p className={cx("mt-2 font-semibold text-text-brand", "text-[72px] leading-none")}>{digits(lang, done.serial_number)}</p>
      <p className="mt-4 text-h5 font-semibold text-text-primary">{t(`Come at ${done.time_slot}`, `${time(lang, done.time_slot)}-এ আসুন`)}</p>
      <p className="mt-1 text-body-1 text-text-secondary">{longDate(lang, done.date)}, {doctor.chamber ?? doctor.name}</p>
      <p className="mt-6 text-body-2 text-text-secondary">{t("Save or screenshot this page. Show the serial at the chamber.", "এই পেজটি সেভ বা স্ক্রিনশট করে রাখুন। চেম্বারে সিরিয়াল দেখান।")}</p>
      <div className="mt-6 flex justify-center gap-3">
        <ButtonLink href={`/${doctor.slug}`} variant="secondary">{t("Back to the doctor's page", "চিকিৎসকের পেজে ফিরুন")}</ButtonLink>
      </div>
    </main>
  );
}
