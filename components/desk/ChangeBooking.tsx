"use client";
// Change a booking: why first, then a new time or cancel. The reason decides
// what the patient is told, and whether they're owed a new day.
import { useState } from "react";
import { Button, Modal, RadioGroup, SegmentedControl, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { addDays, isoDate } from "@/lib/doctor/format";
import { longDate, time } from "@/lib/i18n";
import { deskError, deskPost } from "./shared";
import { SlotPicker } from "./SlotPicker";

type Target = { id: string; name: string; date: string; time: string };

export function ChangeBooking({ visit, start = "ask", canMove = true, onClose, onDone }: { visit: Target; start?: "ask" | "move"; canMove?: boolean; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [what, setWhat] = useState(canMove ? "move" : "cancel");
  const [step, setStep] = useState(start === "move" ? 2 : 1);
  const [date, setDate] = useState(addDays(isoDate(), 1));
  const [slot, setSlot] = useState("");
  const [busy, setBusy] = useState(false);
  const moving = step === 2;

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true);
    const r = await deskPost({ id: visit.id, ...body });
    setBusy(false);
    if (!r.ok) return show({ status: "error", title: deskError(lang, r.json.error) });
    show({ status: "success", title: done });
    onDone();
  }

  const next = () => {
    if (what === "move") setStep(2);
    else void send({ action: "cancel", reason, note }, t("Booking cancelled", "বুকিং বাতিল হয়েছে"));
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={moving ? t("Choose a new time", "নতুন সময় বেছে নিন") : t("Change this booking", "বুকিং বদলান")}
      description={`${visit.name}, ${longDate(lang, visit.date)}, ${time(lang, visit.time)}`}
      footer={moving ? (
        <>
          <Button variant="secondary" onClick={() => (start === "move" ? onClose() : setStep(1))}>{t("Back", "ফিরে যান")}</Button>
          <Button disabled={!slot} loading={busy} onClick={() => send({ action: "move", date, time_slot: slot }, t("Booking moved", "বুকিং সরানো হয়েছে"))}>
            {slot ? t(`Move to ${slot}`, `${time(lang, slot)}-এ সরান`) : t("Move", "সরান")}
          </Button>
        </>
      ) : (
        <>
          <Button variant="secondary" onClick={onClose}>{t("Keep booking", "বুকিং থাকুক")}</Button>
          <Button variant={what === "cancel" ? "destructive" : "primary"} disabled={!reason} loading={busy} onClick={next}>
            {what === "cancel" ? t("Cancel booking", "বুকিং বাতিল করুন") : t("Choose a time", "সময় বেছে নিন")}
          </Button>
        </>
      )}
    >
      {moving ? (
        <SlotPicker date={date} onDate={setDate} value={slot} onPick={setSlot} />
      ) : (
        <div className="flex flex-col gap-4">
          <RadioGroup
            name="why"
            legend={t("Why?", "কেন?")}
            value={reason}
            onChange={setReason}
            options={[
              { value: "patient-phone", label: t("Patient asked by phone", "রোগী ফোনে বলেছেন") },
              { value: "patient-chamber", label: t("Patient asked at the chamber", "রোগী চেম্বারে বলেছেন") },
              { value: "doctor-away", label: t("Doctor unavailable", "চিকিৎসক থাকতে পারছেন না") },
              { value: "chamber-closed", label: t("Chamber closed", "চেম্বার বন্ধ") },
              { value: "duplicate", label: t("Booked twice", "দুবার বুক হয়েছে") },
              { value: "other", label: t("Other", "অন্য কারণ") },
            ]}
          />
          {reason === "other" && (
            <TextInput label={t("What happened", "কী হয়েছে")} hint={t("The patient sees this.", "রোগী এটি দেখবেন।")} value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} />
          )}
          {canMove && <SegmentedControl label={t("What to do", "কী করবেন")} fullWidth value={what} onChange={setWhat}
            segments={[{ value: "move", label: t("Move to another time", "অন্য সময়ে সরান") }, { value: "cancel", label: t("Cancel it", "বাতিল করুন") }]} />}
        </div>
      )}
    </Modal>
  );
}
