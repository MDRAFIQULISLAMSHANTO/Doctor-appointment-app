"use client";
// Choose a new day and time for a booking, then confirm (Patient 5.1–5.7).
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Alert, Button } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { digits, longDate, phoneText, time } from "@/lib/i18n";
import type { DayAvailability } from "@/lib/booking/slots";
import { closestFree, DayPicker, freeSlots, TimeGrid, useDaySlots } from "./parts";

export function MoveFlow({ token, doctorId, doctorName, phone, current, days, today }: {
  token: string; doctorId: string; doctorName: string; phone: string | null;
  current: { date: string; time: string; serial: number }; days: DayAvailability[]; today: string;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [date, setDate] = useState<string | null>(closestFree(days, null)?.date ?? null);
  const [slot, setSlot] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const day = useDaySlots(doctorId, date, version);
  const session = day.data?.slots.find((s) => s.slot === slot)?.session ?? 1;
  const serial = day.data?.sessions.find((s) => s.n === session)?.next_serial ?? null;
  const sameAsNow = date === current.date && slot === current.time;

  async function move() {
    if (!date || !slot) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/b/${token}/move`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, time_slot: slot, lang }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) { router.push(`/b/${token}?moved=1`); router.refresh(); return; }
      setErr(j.error || t("Couldn't move it. Try again.", "সরানো যায়নি। আবার চেষ্টা করুন।"));
      if (j.code === "taken") { setSlot(null); setVersion((v) => v + 1); }
    } catch {
      setErr(t("Your booking wasn't moved. Check your internet and try again.", "বুকিং সরানো হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-4 md:pt-8">
      <Link href={`/b/${token}`} className="-ml-1 flex h-11 w-fit items-center gap-1 text-label-3 font-medium text-text-brand hover:underline"><ChevronLeft size={18} aria-hidden />{t("Your booking", "আপনার বুকিং")}</Link>
      <h1 className="mt-4 text-h1 font-semibold text-text-primary">{t("Choose a new time", "নতুন সময় বেছে নিন")}</h1>
      <p className="mt-1 text-body-1 text-text-secondary">
        {t(`Now: ${current.time}, ${longDate(lang, current.date)}, serial ${current.serial}. ${doctorName}.`, `এখন: ${time(lang, current.time)}, ${longDate(lang, current.date)}, সিরিয়াল ${digits(lang, current.serial)}। ${doctorName}।`)}
      </p>
      <div className="mt-6"><DayPicker days={days} today={today} selected={date} onSelect={(d) => { setDate(d); setSlot(null); setErr(null); }} /></div>
      {date && (
        <section className="mt-8" aria-live="polite">
          <h2 className="text-h5 font-semibold text-text-primary">{longDate(lang, date)}</h2>
          <div className="mt-3">
            {day.loading ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <span key={i} aria-hidden className="block h-11 animate-pulse rounded-12 bg-background-tertiary" />)}</div>
            ) : day.data && freeSlots(day.data).length > 0 ? (
              <TimeGrid data={day.data} selected={slot} onSelect={(s) => { setSlot(s); setErr(null); }} />
            ) : (
              <p className="text-body-2 text-text-secondary">{t("No times left on this day. Choose another day.", "এই দিনে আর সময় নেই। অন্য দিন বেছে নিন।")}{phone ? t(` Or call ${phoneText(phone)}.`, ` বা ${phoneText(phone)} নম্বরে ফোন করুন।`) : ""}</p>
            )}
          </div>
        </section>
      )}
      {err && <Alert className="mt-6" status="error" live="assertive" title={err} />}
      <div className="mt-8">
        {slot && date && !sameAsNow && (
          <p className="mb-3 text-body-2 text-text-secondary">
            <span className="font-medium text-text-primary">{time(lang, slot)}, {longDate(lang, date)}</span>
            {serial ? t(`. Your new serial will be ${serial}.`, `। নতুন সিরিয়াল হবে ${digits(lang, serial)}।`) : ""}
          </p>
        )}
        <Button fullWidth disabled={!slot || sameAsNow} loading={busy} onClick={move}>{t("Move to this time", "এই সময়ে সরান")}</Button>
      </div>
    </main>
  );
}
