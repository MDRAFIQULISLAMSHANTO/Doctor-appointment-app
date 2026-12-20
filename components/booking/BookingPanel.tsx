"use client";
// Book a visit on the doctor's page: pick a day and time, say who it's for,
// confirm. Free places come from the doctor's real schedule and bookings.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronLeft } from "lucide-react";
import { Alert, Button, ButtonLink, PhoneInput, SegmentedControl, Select, Skeleton, TextArea, TextInput } from "@/components/ds";
import { cx } from "@/lib/cx";
import { parseTime, plusDays, weekday, type DayAvailability, type Slot } from "@/lib/booking/slots";

export type BookingDoctor = { id: string; name: string; services: string[]; phone: string | null; hospital: string | null };
type Booked = { serial_number: number; date: string; time_slot: string; name: string; guest: boolean };

const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const utc = (iso: string) => new Date(iso + "T00:00:00Z");

const PARTS = [
  { label: "Morning", from: 0, to: 12 * 60 },
  { label: "Afternoon", from: 12 * 60, to: 17 * 60 },
  { label: "Evening", from: 17 * 60, to: 24 * 60 },
];

/** 01712345678, 8801712345678 or +880 1712… → 01712345678; "" if it isn't a Bangladeshi mobile. */
function mobile(v: string) {
  const d = v.replace(/\D/g, "").replace(/^88(?=01)/, "").replace(/^880?(?=1\d{9}$)/, "0").replace(/^(?=1\d{9}$)/, "0");
  return /^01[3-9]\d{8}$/.test(d) ? d : "";
}

export function BookingPanel({ doctor, days, today, me, initialDate }: { doctor: BookingDoctor; days: DayAvailability[]; today: string; me: { name: string } | null; initialDate?: string }) {
  const firstFree = days.find((d) => d.free > 0)?.date ?? null;
  const asked = days.find((d) => d.date === initialDate && d.free > 0)?.date;
  const [date, setDate] = useState<string | null>(asked ?? firstFree);
  const [slot, setSlot] = useState<string | null>(null);
  const [step, setStep] = useState<"time" | "details" | "done">("time");
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; slots: Slot[]; failed: boolean } | null>(null);
  const [notice, setNotice] = useState("");
  const [booked, setBooked] = useState<Booked | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const key = `${date}:${tick}`;
  useEffect(() => {
    if (!date) return;
    let live = true;
    fetch(`/api/slots?doctor_id=${doctor.id}&date=${date}`)
      .then(async (r) => (r.ok ? ((await r.json()).slots as Slot[]) : null))
      .catch(() => null)
      .then((slots) => live && setLoaded({ key: `${date}:${tick}`, slots: (slots ?? []).filter((s) => !s.past), failed: !slots }));
    return () => {
      live = false;
    };
  }, [doctor.id, date, tick]);

  // Moving between steps replaces the panel, so focus follows to its heading.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);
  const go = (s: typeof step) => {
    moved.current = true;
    setStep(s);
  };

  const ready = loaded?.key === key ? loaded : null;
  const dayName = (iso: string) => (iso === today ? "Today" : iso === plusDays(today, 1) ? "Tomorrow" : LONG.format(utc(iso)));

  if (step === "done" && booked) {
    return (
      <section aria-labelledby="booking-h" className="overflow-hidden rounded-20 border border-border-secondary bg-background-primary">
        <div className="bg-brand-base px-6 py-7 text-center text-text-on-brand">
          <h2 id="booking-h" ref={heading} tabIndex={-1} className="text-label-2 font-medium outline-none">Booked. Your serial number is</h2>
          <p className="mt-2 text-title-1 font-semibold tabular-nums">{booked.serial_number}</p>
        </div>
        <div className="border-t border-dashed border-border-secondary px-6 py-5">
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-body-2">
            <dt className="text-text-secondary">Patient</dt><dd className="font-medium text-text-primary">{booked.name}</dd>
            <dt className="text-text-secondary">When</dt><dd className="font-medium text-text-primary">{LONG.format(utc(booked.date))}, {booked.time_slot}</dd>
            <dt className="text-text-secondary">Doctor</dt><dd className="font-medium text-text-primary">{doctor.name}</dd>
            {doctor.hospital && <><dt className="text-text-secondary">Where</dt><dd className="font-medium text-text-primary">{doctor.hospital}</dd></>}
          </dl>
          <p className="mt-4 text-body-2 text-text-secondary">Give this serial number at the front desk. A screenshot is enough.</p>
          <div className="mt-5 flex flex-col gap-2">
            {booked.guest ? (
              <>
                <ButtonLink href="/patient/register" fullWidth>Create a patient account</ButtonLink>
                <p className="text-center text-body-3 text-text-secondary">Optional. It keeps your prescriptions on your phone.</p>
              </>
            ) : (
              <ButtonLink href="/patient" fullWidth>See my visits</ButtonLink>
            )}
            <Button
              variant="ghost"
              fullWidth
              onClick={() => {
                setSlot(null);
                setTick((t) => t + 1);
                go("time");
              }}
            >
              Book another visit
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (step === "details" && date && slot) {
    return (
      <Details
        doctor={doctor}
        me={me}
        heading={heading}
        when={`${dayName(date)}, ${slot}`}
        date={date}
        slot={slot}
        onBack={() => go("time")}
        onTaken={(msg) => {
          setNotice(msg);
          setSlot(null);
          setTick((t) => t + 1);
          go("time");
        }}
        onBooked={(b) => {
          setBooked(b);
          setNotice("");
          go("done");
        }}
      />
    );
  }

  return (
    <section aria-labelledby="booking-h" className="rounded-20 border border-border-secondary bg-background-primary p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="booking-h" ref={heading} tabIndex={-1} className="text-h4 font-semibold text-text-primary outline-none">Book a visit</h2>
        {date && <span className="text-body-2 text-text-secondary">{MONTH.format(utc(date))}</span>}
      </div>
      {notice && <Alert className="mt-4" status="warning" title={notice} />}

      {!date ? (
        <div className="mt-4 space-y-4">
          <p className="text-body-2 text-text-secondary">There are no free times online in the next 30 days.</p>
          {doctor.phone && <ButtonLink href={`tel:${doctor.phone}`} variant="secondary" fullWidth>Call {doctor.phone}</ButtonLink>}
        </div>
      ) : (
        <>
          <div role="group" aria-label="Choose a day" className="-mx-5 mt-4 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:thin] md:-mx-6 md:scroll-px-6 md:px-6">
            {days.map((d) => {
              const on = d.date === date;
              const off = d.free === 0;
              return (
                <button
                  key={d.date}
                  type="button"
                  disabled={off}
                  aria-pressed={on}
                  aria-label={`${dayName(d.date)}, ${!d.open ? "closed" : off ? "full" : `${d.free} free`}`}
                  onClick={() => {
                    setDate(d.date);
                    setSlot(null);
                    setNotice("");
                  }}
                  className={cx(
                    "flex w-15 shrink-0 snap-start flex-col items-center rounded-12 border py-2 transition-colors",
                    on ? "border-brand-base bg-brand-base text-text-on-brand" : off ? "border-transparent bg-background-secondary text-text-tertiary" : "border-border-secondary text-text-primary hover:border-brand-base",
                  )}
                >
                  <span className="text-body-3">{d.date === today ? "Today" : weekday(d.date)}</span>
                  <span className="text-h5 font-semibold tabular-nums">{Number(d.date.slice(8))}</span>
                  <span className="text-tiny">{!d.open ? "Closed" : off ? "Full" : `${d.free} free`}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 min-h-40" aria-live="polite" aria-busy={!ready}>
            {!ready ? (
              <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>
            ) : ready.failed ? (
              <Alert status="error" title="Times didn't load" description="Check your connection." action={<Button size="xs" variant="secondary" onClick={() => setTick((t) => t + 1)}>Try again</Button>} />
            ) : !ready.slots.some((s) => s.available) ? (
              <p className="text-body-2 text-text-secondary">No times left on this day. Choose another.</p>
            ) : (
              PARTS.map((p) => {
                const list = ready.slots.filter((s) => parseTime(s.slot) >= p.from && parseTime(s.slot) < p.to);
                if (!list.length) return null;
                return (
                  <fieldset key={p.label} className="mb-4">
                    <legend className="mb-2 text-label-3 font-medium text-text-secondary">{p.label}</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {list.map((s) => (
                        <button
                          key={s.slot}
                          type="button"
                          disabled={!s.available}
                          aria-pressed={slot === s.slot}
                          onClick={() => setSlot(s.slot)}
                          className={cx(
                            "h-11 rounded-12 border text-label-3 font-medium tabular-nums transition-colors",
                            slot === s.slot ? "border-brand-base bg-brand-subtle text-text-brand ring-1 ring-brand-base" : s.available ? "border-border-secondary text-text-primary hover:border-brand-base" : "border-transparent bg-background-secondary text-text-tertiary line-through",
                          )}
                        >
                          {s.slot}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                );
              })
            )}
          </div>
          <Button fullWidth disabled={!slot} onClick={() => go("details")}>{slot ? `Continue with ${slot}` : "Choose a time"}</Button>
          <p className="mt-3 text-center text-body-3 text-text-secondary">No account needed.</p>
        </>
      )}
    </section>
  );
}

function Details({ doctor, me, heading, when, date, slot, onBack, onTaken, onBooked }: {
  doctor: BookingDoctor;
  me: { name: string } | null;
  heading: React.RefObject<HTMLHeadingElement | null>;
  when: string;
  date: string;
  slot: string;
  onBack: () => void;
  onTaken: (message: string) => void;
  onBooked: (b: Booked) => void;
}) {
  const [who, setWho] = useState(me ? "me" : "other");
  const [f, setF] = useState({ name: "", phone: "", age: "", gender: "", service: doctor.services[0] ?? "Consultation", type: "in-person", problem: "" });
  const [errors, setErrors] = useState<{ name?: string; phone?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const guest = who === "other";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const phone = mobile(f.phone);
    const next = guest ? { name: f.name.trim() ? undefined : "Enter the patient's name.", phone: phone ? undefined : "Enter an 11-digit mobile number, like 01712345678." } : {};
    setErrors(next);
    if (next.name || next.phone) return;
    setBusy(true);
    try {
      const res = await fetch(guest ? "/api/appointments/guest" : "/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctor_id: doctor.id, date, time_slot: slot, service: f.service, visit_type: f.type, problem_text: f.problem.trim(),
          ...(guest ? { guest_name: f.name.trim(), guest_phone: phone, guest_age: f.age || null, guest_gender: f.gender || null } : {}),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409) return onTaken(j.error ?? "That time isn't available. Choose another.");
      if (!res.ok) return setErrors({ form: j.error ?? "Couldn't book it. Try again." });
      onBooked({ ...j.appointment, name: guest ? f.name.trim() : me!.name, guest });
    } catch {
      setErrors({ form: "No connection. Check your internet and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="booking-h" className="rounded-20 border border-border-secondary bg-background-primary p-5 md:p-6">
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" iconOnly label="Change the time" leftIcon={<ChevronLeft size={20} />} onClick={onBack} className="-ml-2" />
        <div className="min-w-0">
          <h2 id="booking-h" ref={heading} tabIndex={-1} className="text-h5 font-semibold text-text-primary outline-none">Who is the visit for?</h2>
          <p className="text-body-2 text-text-secondary">{when}</p>
        </div>
      </div>
      <form className="mt-4 flex flex-col gap-3" onSubmit={submit} noValidate>
        {me && <SegmentedControl label="Who is the visit for?" fullWidth value={who} onChange={setWho} segments={[{ value: "me", label: me.name }, { value: "other", label: "Someone else" }]} />}
        {guest && (
          <>
            <TextInput label="Patient's name" autoComplete={me ? "off" : "name"} value={f.name} error={errors.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} />
            <PhoneInput label="Mobile number" value={f.phone} error={errors.phone} onChange={(phone) => setF({ ...f, phone })} />
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Age" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
              <Select label="Sex" value={f.gender} placeholder="Choose" onChange={(e) => setF({ ...f, gender: e.target.value })} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }]} />
            </div>
          </>
        )}
        {doctor.services.length > 1 && <Select label="Service" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })} options={doctor.services.map((s) => ({ value: s, label: s }))} />}
        <SegmentedControl label="Visit type" fullWidth value={f.type} onChange={(type) => setF({ ...f, type })} segments={[{ value: "in-person", label: "At the chamber" }, { value: "online", label: "Online" }]} />
        <TextArea label="What's the problem?" optional rows={3} maxLength={1000} value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value })} placeholder="For example: knee pain for two weeks" />
        {errors.form && <Alert status="error" title={errors.form} />}
        <Button htmlType="submit" fullWidth loading={busy}>Confirm booking</Button>
      </form>
    </section>
  );
}
