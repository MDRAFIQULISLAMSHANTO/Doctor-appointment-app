"use client";
// One person on the desk's list: who they are, what they owe, and everything
// the desk can do for them.
import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { Badge, Button, Modal } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { ageSexLabel, digits, longDate, phoneText, taka, time } from "@/lib/i18n";
import { reasonText } from "@/lib/booking/reasons";
import { load, useOffline } from "@/lib/offline/store";
import { paidText, statusOf, type DeskVisit } from "./shared";

type More = { seen: number; missed: number; fee_changes: { from_fee: number | null; to_fee: number | null; reason: string; changed_by: string | null; created_at: string }[] };
export type SheetDo = "fee" | "change-fee" | "change" | "move";

export function PatientSheet({ visit: v, today, full, isDoctor, busy, act, open, onClose }: {
  visit: DeskVisit; today: string; full: boolean; isDoctor: boolean; busy: boolean;
  act: (body: Record<string, unknown>, done?: string) => Promise<boolean>; open: (what: SheetDo) => void; onClose: () => void;
}) {
  const { t, lang } = useLang();
  const [more, setMore] = useState<More | null>(null);
  useEffect(() => {
    if (v.id.startsWith("local:")) return;
    let live = true;
    load<More>(`/api/desk?patient=${v.id}`).then((j) => live && setMore(j)).catch(() => {});
    return () => { live = false; };
  }, [v.id]);

  // Moving, cancelling and changing a fee reach the patient or the accounts at once.
  const { online } = useOffline();
  const here = !online || v.id.startsWith("local:");
  const st = statusOf(lang, v.status);
  const now = v.date === today;
  const go = (action: string, done?: string) => void act({ action, id: v.id }, done);
  const booked = v.status === "scheduled";
  const waiting = v.status === "checked-in";
  const owed = v.status === "cancelled" || v.status === "left-early";
  const changes: Record<string, string> = {
    "wrong-service": t("wrong service", "ভুল সেবা"), discount: t("doctor's discount", "চিকিৎসকের ছাড়"), "extra-service": t("extra service", "বাড়তি সেবা"), "money-back": t("money given back", "টাকা ফেরত"), other: t("other", "অন্য কারণ"),
  };

  return (
    <Modal open onClose={onClose} size="md"
      title={`${v.serial ? `${digits(lang, v.serial)}. ` : ""}${v.name}`}
      description={[ageSexLabel(lang, v.age, v.gender), v.code].filter(Boolean).join(" · ") || undefined}>
      <div className="flex flex-col gap-4 pb-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge color={st.color}>{st.label}</Badge>
          {v.emergency && <Badge color="red">{t("Emergency", "জরুরি")}</Badge>}
          <span className="text-body-2 text-text-secondary">{now ? "" : `${longDate(lang, v.date)}, `}{time(lang, v.time)}{v.walk_in ? t(", walk-in", ", সরাসরি এসেছেন") : ""}{v.online ? t(", video visit", ", ভিডিও ভিজিট") : ""}</span>
        </div>
        {v.status === "cancelled" && v.cancel_reason && <p className="text-body-2 text-text-secondary">{reasonText(lang, v.cancel_reason, true)}</p>}

        {v.phone && (
          <a href={`tel:${v.phone}`} className="flex min-h-12 items-center justify-between rounded-12 border border-border-tertiary px-4 text-label-2 text-text-primary hover:bg-background-hover">
            {phoneText(v.phone)} <span className="inline-flex items-center gap-1.5 text-text-brand"><Phone size={16} aria-hidden />{t("Call", "ফোন করুন")}</span>
          </a>
        )}

        <div className="rounded-12 border border-border-tertiary px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-body-3 text-text-secondary">{v.service ?? t("Fee", "ফি")}</p>
              <p className="text-label-1 font-semibold text-text-primary">{v.paid_method ? paidText(lang, v) : taka(lang, v.fee ?? 0, { free: true })}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {full && !here && (!v.paid_method || isDoctor) && !owed && v.status !== "no-show" && <Button size="xs" variant="ghost" onClick={() => open("change-fee")}>{t("Change fee", "ফি বদলান")}</Button>}
              {full && !v.paid_method && !owed && v.status !== "no-show" && <Button size="xs" onClick={() => open("fee")}>{t("Take fee", "ফি নিন")}</Button>}
              {full && !here && !!v.paid_amount && (owed || v.status === "no-show") && <Button size="xs" variant="secondary" loading={busy} onClick={() => go("money-back", t("Money given back", "টাকা ফেরত রাখা হয়েছে"))}>{t("Money given back", "টাকা ফেরত দিয়েছি")}</Button>}
            </div>
          </div>
          {more?.fee_changes.map((c) => (
            <p key={c.created_at} className="mt-2 text-body-3 text-text-tertiary">
              {taka(lang, c.from_fee ?? 0)} → {taka(lang, c.to_fee ?? 0)}, {changes[c.reason.split(": ")[0]] ?? c.reason}{c.reason.includes(": ") ? ` (${c.reason.split(": ").slice(1).join(": ")})` : ""}, {c.changed_by}
            </p>
          ))}
        </div>

        {more && (more.seen > 0 || more.missed > 0) && (
          <p className="text-body-2 text-text-secondary">
            {t(`${more.seen} visit${more.seen === 1 ? "" : "s"} here before`, `আগে ${digits(lang, more.seen)} বার এসেছেন`)}
            {more.missed > 0 && <span className="text-status-error-dark">{t(`, missed ${more.missed}`, `, ${digits(lang, more.missed)} বার আসেননি`)}</span>}
          </p>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {now && (booked || v.status === "no-show") && <Button size="sm" loading={busy} onClick={() => go("check-in", t(`${v.name} is waiting`, `${v.name} অপেক্ষায় আছেন`))}>{t("Arrived", "এসেছেন")}</Button>}
          {now && waiting && !v.called_at && <Button size="sm" disabled={!full} loading={busy} onClick={() => go("call", t(`Calling ${v.name}`, `${v.name}-কে ডাকা হচ্ছে`))}>{t("Call in", "ডাকুন")}</Button>}
          {now && waiting && v.called_at && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("uncall")}>{t("They're not here", "এখানে নেই")}</Button>}
          {now && (booked || waiting) && full && !v.emergency && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("emergency")}>{t("Call next, emergency", "জরুরি, এর পরেই ডাকুন")}</Button>}
          {now && v.emergency && (booked || waiting) && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("not-emergency")}>{t("Not an emergency", "জরুরি নয়")}</Button>}
          {now && waiting && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("undo-check-in")}>{t("Undo arrival", "আসা বাতিল করুন")}</Button>}
          {now && (waiting || v.status === "in-consultation") && full && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("left-early")}>{t("Left before being seen", "না দেখিয়ে চলে গেছেন")}</Button>}
          {now && v.status === "left-early" && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("undo-left-early")}>{t("They came back", "ফিরে এসেছেন")}</Button>}
          {now && booked && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("no-show")}>{t("Didn't come", "আসেননি")}</Button>}
          {!here && (booked || waiting) && <Button size="sm" variant="secondary" onClick={() => open("change")}>{t("Move or cancel", "সরান বা বাতিল করুন")}</Button>}
          {!here && (v.status === "no-show" || v.needs_new_day || v.status === "left-early") && <Button size="sm" variant="secondary" onClick={() => open("move")}>{t("Give a new day", "নতুন দিন দিন")}</Button>}
          {!here && v.status === "cancelled" && v.date >= today && <Button size="sm" variant="secondary" loading={busy} onClick={() => go("restore", t("Booking is back", "বুকিং ফিরিয়ে আনা হয়েছে"))}>{t("Bring booking back", "বুকিং ফিরিয়ে আনুন")}</Button>}
          {!here && v.needs_new_day && <Button size="sm" variant="ghost" loading={busy} onClick={() => go("no-new-day")}>{t("No new day needed", "নতুন দিন লাগবে না")}</Button>}
        </div>
        {!online && <p className="text-body-3 text-text-secondary">{t("Moving, cancelling and changing a fee need the internet.", "সরানো, বাতিল ও ফি বদলাতে ইন্টারনেট লাগবে।")}</p>}
      </div>
    </Modal>
  );
}
