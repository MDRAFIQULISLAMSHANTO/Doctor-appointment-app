"use client";
// Taking a fee, and changing one (always with a reason).
import { useState } from "react";
import { Button, Modal, RadioGroup, SegmentedControl, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { taka } from "@/lib/i18n";
import { deskError, deskPost, type DeskFee } from "./shared";

type Target = { id: string; name: string; fee: number | null; paid_amount?: number | null; service?: string | null };

function Services({ fees, amount, onPick }: { fees: DeskFee[]; amount: string; onPick: (f: DeskFee) => void }) {
  const { lang } = useLang();
  const priced = fees.filter((f) => f.fee !== null);
  if (!priced.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {priced.map((f) => (
        <button key={f.id} type="button" aria-pressed={amount === String(f.fee)} onClick={() => onPick(f)}
          className={cx("min-h-11 rounded-10 border px-3 text-left text-label-3", amount === String(f.fee) ? "border-border-brand bg-background-selected text-text-primary" : "border-border-secondary text-text-secondary hover:bg-background-hover")}>
          {f.name} · {taka(lang, f.fee, { free: true })}
        </button>
      ))}
    </div>
  );
}

export function TakeFee({ visit, fees, onClose, onDone }: { visit: Target; fees: DeskFee[]; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [amount, setAmount] = useState(visit.fee ? String(visit.fee) : "");
  const [method, setMethod] = useState("cash");
  const [busy, setBusy] = useState(false);
  const free = method === "free";

  async function save() {
    setBusy(true);
    const r = await deskPost({ action: "paid", id: visit.id, amount: free ? 0 : Number(amount), method });
    setBusy(false);
    if (!r.ok) return show({ status: "error", title: deskError(lang, r.json.error) });
    show({ status: "success", title: t(`Fee saved for ${visit.name}`, `${visit.name}-এর ফি রাখা হয়েছে`) });
    onDone();
  }

  return (
    <Modal open onClose={onClose} title={t(`Fee from ${visit.name}`, `${visit.name}-এর ফি`)}
      footer={<>
        <Button variant="secondary" onClick={onClose}>{t("Not paid yet", "এখনও দেননি")}</Button>
        <Button loading={busy} disabled={!free && amount === ""} onClick={save}>{t("Save fee", "ফি রাখুন")}</Button>
      </>}>
      <div className="flex flex-col gap-4 pb-1">
        <SegmentedControl label={t("Paid by", "কীভাবে দিয়েছেন")} value={method} onChange={setMethod} fullWidth segments={[
          { value: "cash", label: t("Cash", "নগদ") }, { value: "bkash", label: t("bKash", "বিকাশ") }, { value: "nagad", label: "Nagad" }, { value: "free", label: t("Free", "ফ্রি") },
        ]} />
        {!free && (
          <>
            <Services fees={fees} amount={amount} onPick={(f) => setAmount(String(f.fee))} />
            <TextInput label={t("Amount (৳)", "টাকা (৳)")} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} />
          </>
        )}
      </div>
    </Modal>
  );
}

export function ChangeFee({ visit, fees, onClose, onDone }: { visit: Target; fees: DeskFee[]; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const now = visit.paid_amount ?? visit.fee ?? 0;
  const [amount, setAmount] = useState(String(now));
  const [service, setService] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const r = await deskPost({ action: "change-fee", id: visit.id, amount: Number(amount), service_id: service, reason, note });
    setBusy(false);
    if (!r.ok) return show({ status: "error", title: deskError(lang, r.json.error) });
    show({ status: "success", title: t("Fee changed", "ফি বদলানো হয়েছে") });
    onDone();
  }

  return (
    <Modal open onClose={onClose} size="md" title={t("Change the fee", "ফি বদলান")}
      description={t(`${visit.name}, now ${taka(lang, now, { free: true })}`, `${visit.name}, এখন ${taka(lang, now, { free: true })}`)}
      footer={<>
        <Button variant="secondary" onClick={onClose}>{t("Keep it", "যেমন আছে থাকুক")}</Button>
        <Button loading={busy} disabled={!reason || amount === ""} onClick={save}>{t("Change fee", "ফি বদলান")}</Button>
      </>}>
      <div className="flex flex-col gap-4">
        <Services fees={fees} amount={amount} onPick={(f) => { setAmount(String(f.fee)); setService(f.id); }} />
        <TextInput label={t("Amount (৳)", "টাকা (৳)")} inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/\D/g, "").slice(0, 7)); }} />
        <RadioGroup name="fee-why" legend={t("Why?", "কেন?")} value={reason} onChange={setReason} options={[
          { value: "wrong-service", label: t("Wrong service was chosen", "ভুল সেবা বাছা হয়েছিল") },
          { value: "discount", label: t("Doctor's discount", "চিকিৎসক ছাড় দিয়েছেন") },
          { value: "extra-service", label: t("Extra service", "বাড়তি সেবা") },
          { value: "other", label: t("Other", "অন্য কারণ") },
        ]} />
        {reason === "other" && <TextInput label={t("What happened", "কী হয়েছে")} value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} />}
        <p className="text-body-3 text-text-secondary">{t("The old fee, the reason and who changed it are kept.", "আগের ফি, কারণ ও কে বদলেছেন তা রাখা থাকে।")}</p>
      </div>
    </Modal>
  );
}
