"use client";
// Under the patient's name once the visit has started: the fee and how it was
// paid, and booking the come-back visit written on the prescription.
import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button, Modal, useToast } from "@/components/ds";
import { ChangeFee, TakeFee } from "@/components/desk/FeeModal";
import { deskError, deskPost, paidText } from "@/components/desk/shared";
import { SlotPicker } from "@/components/desk/SlotPicker";
import { useLang } from "@/components/i18n/LangProvider";
import { isoDate } from "@/lib/doctor/format";
import type { Visit } from "@/lib/doctor/types";
import { followUpFee } from "@/lib/fees";
import { longDate, taka, time } from "@/lib/i18n";
import { useOffline } from "@/lib/offline/store";
import { useDoctor } from "../DoctorContext";

export function VisitMoney({ visit, next, booked, onChanged }: { visit: Visit; next: string | null; booked: Visit | null; onChanged: () => void }) {
  const { t, lang } = useLang();
  const { doctor } = useDoctor();
  const [open, setOpen] = useState<"fee" | "change" | "back" | null>(null);
  // A changed fee reaches the accounts at once, so it waits for the internet.
  const { online } = useOffline();
  if (!["in-consultation", "checked-out"].includes(visit.status)) return null;
  const target = { id: visit.id, name: visit.patient?.name ?? t("Patient", "রোগী"), fee: visit.fee, paid_amount: visit.paid_amount, service: visit.service };
  const v = { paid_amount: visit.paid_amount ?? null, paid_method: visit.paid_method ?? null };
  const done = () => { setOpen(null); onChanged(); };
  const comeBack = visit.status === "checked-out" && !!visit.patient?.id && (booked || (next && next >= isoDate()));
  if (!doctor.full && !comeBack) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-tertiary bg-background-secondary px-4 py-2 md:px-5">
      {doctor.full && (
        <span className="flex flex-wrap items-center gap-2 text-label-3 text-text-primary">
          {v.paid_method ? paidText(lang, v) : t(`Fee ${taka(lang, visit.fee ?? 0, { free: true })}, not paid yet`, `ফি ${taka(lang, visit.fee ?? 0, { free: true })}, এখনও দেননি`)}
          {!v.paid_method && <Button size="xs" variant="secondary" onClick={() => setOpen("fee")}>{t("Record payment", "ফি রাখুন")}</Button>}
          <Button size="xs" variant="ghost" disabled={!online || visit.id.startsWith("local:")} onClick={() => setOpen("change")}>{t("Change fee", "ফি বদলান")}</Button>
        </span>
      )}
      {comeBack && (booked ? (
        <span className="text-label-3 text-text-secondary">{t(`Coming back ${longDate(lang, booked.date)}, ${booked.time_slot}`, `আবার আসবেন ${longDate(lang, booked.date)}, ${time(lang, booked.time_slot)}`)}</span>
      ) : (
        <Button size="xs" variant="secondary" leftIcon={<CalendarPlus size={14} aria-hidden />} onClick={() => setOpen("back")}>{t("Book the come-back visit", "আবার আসার বুকিং দিন")}</Button>
      ))}
      {open === "fee" && <TakeFee visit={target} fees={doctor.fees} onClose={() => setOpen(null)} onDone={done} />}
      {open === "change" && <ChangeFee visit={target} fees={doctor.fees} onClose={() => setOpen(null)} onDone={done} />}
      {open === "back" && next && <ComeBack patientId={visit.patient!.id} name={target.name} date={next} onClose={() => setOpen(null)} onDone={done} />}
    </div>
  );
}

function ComeBack({ patientId, name, date: first, onClose, onDone }: { patientId: string; name: string; date: string; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useLang();
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [date, setDate] = useState(first);
  const [slot, setSlot] = useState("");
  const [busy, setBusy] = useState(false);
  async function book() {
    setBusy(true);
    const r = await deskPost({ action: "book", patient_id: patientId, date, time_slot: slot, service_id: followUpFee(doctor.fees)?.id }, { name });
    setBusy(false);
    if (!r.ok) return show({ status: "error", title: deskError(lang, r.json.error) });
    show({ status: "success", title: r.json.queued ? t("Booking request saved. It's booked when you're back online.", "বুকিং অনুরোধ রাখা হয়েছে। ইন্টারনেট ফিরলে বুক হবে।") : t(`${name} is booked`, `${name}-এর বুকিং হয়েছে`), description: `${longDate(lang, date)}, ${time(lang, slot)}` });
    onDone();
  }
  return (
    <Modal open onClose={onClose} size="md" title={t("Come-back visit", "আবার আসার বুকিং")} description={name}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Back", "ফিরে যান")}</Button><Button disabled={!slot} loading={busy} onClick={book}>{t("Book", "বুক করুন")}</Button></>}>
      <SlotPicker date={date} onDate={setDate} value={slot} onPick={setSlot} />
    </Modal>
  );
}
