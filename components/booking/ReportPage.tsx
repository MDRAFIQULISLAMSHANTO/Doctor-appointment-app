"use client";
// "Report this page" (Patient journey 1.32): anyone can tell BookMyDoc a
// doctor's page looks wrong. No account needed; no medical details asked for.
import { useState } from "react";
import { Button, Modal, RadioGroup, TextArea, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";

const REASONS = [
  { value: "details", en: "The name or degrees are wrong", bn: "নাম বা ডিগ্রি ভুল" },
  { value: "contact", en: "The address or phone is wrong", bn: "ঠিকানা বা ফোন নম্বর ভুল" },
  { value: "not-doctor", en: "This person isn't a doctor", bn: "এই ব্যক্তি চিকিৎসক নন" },
  { value: "other", en: "Something else", bn: "অন্য কিছু" },
];

export function ReportPage({ doctorId }: { doctorId: string }) {
  const { t, lang } = useLang();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) { setError(t("Choose what is wrong.", "কী ভুল তা বেছে নিন।")); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/report-page", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ doctor_id: doctorId, reason, details, lang }) });
      if (!res.ok) throw new Error();
      setOpen(false);
      setReason(null);
      setDetails("");
      toast.show({ status: "success", title: t("Report sent. Thank you.", "রিপোর্ট পাঠানো হয়েছে। ধন্যবাদ।") });
    } catch {
      setError(t("Couldn't send it. Check your internet and try again.", "পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 flex h-11 items-center text-body-2 text-text-secondary underline underline-offset-2 hover:text-text-primary">
        {t("Report this page", "এই পেজ রিপোর্ট করুন")}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("Report this page", "এই পেজ রিপোর্ট করুন")}
        description={t("Tell us what looks wrong. We check every report.", "কী ভুল মনে হচ্ছে জানান। আমরা প্রতিটি রিপোর্ট দেখি।")}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t("Cancel", "বাতিল")}</Button>
            <Button onClick={send} loading={busy}>{t("Send report", "রিপোর্ট পাঠান")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <RadioGroup
            name="report-reason"
            legend={t("What is wrong?", "কী ভুল?")}
            options={REASONS.map((r) => ({ value: r.value, label: t(r.en, r.bn) }))}
            value={reason}
            onChange={setReason}
            error={error && !reason ? error : undefined}
          />
          <TextArea
            label={t("Tell us more", "আরও জানান")}
            optional
            hint={t("Please don't include medical details.", "চিকিৎসা-সংক্রান্ত তথ্য লিখবেন না।")}
            value={details}
            maxLength={1000}
            onChange={(e) => setDetails(e.target.value)}
          />
          {error && reason && <p className="text-body-2 text-status-error-base">{error}</p>}
        </div>
      </Modal>
    </>
  );
}
