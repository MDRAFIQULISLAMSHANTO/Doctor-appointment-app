// Saved changes in plain words, for the list on the device and for the doctor
// checking a removed assistant's work.
import { digits, longDate, pick, taka, time, type Lang } from "@/lib/i18n";
import { isIsoDate } from "@/lib/booking/slots";
import { methodName } from "@/components/desk/shared";
import type { Change } from "@/lib/offline/types";

export function whatOf(lang: Lang, c: Pick<Change, "kind" | "body">): string {
  const p = (en: string, bn: string) => pick(lang, en, bn);
  const b = c.body;
  if (c.kind === "rx") return p("Prescription", "প্রেসক্রিপশন");
  if (c.kind === "visit" && typeof b.status === "string") {
    const to: Record<string, string> = { "in-consultation": p("Visit started", "ভিজিট শুরু"), "checked-out": p("Visit finished", "ভিজিট শেষ"), "checked-in": p("Waiting", "অপেক্ষায়"), "no-show": p("Didn't come", "আসেননি"), scheduled: p("Not here yet", "এখনও আসেননি"), "left-early": p("Left early", "আগে চলে গেছেন") };
    return to[b.status] ?? p("Visit changed", "ভিজিট বদল");
  }
  switch (b.action) {
    case "check-in": return p("Arrived", "এসেছেন");
    case "undo-check-in": return p("Arrival undone", "আসা বাতিল");
    case "no-show": return p("Didn't come", "আসেননি");
    case "undo-no-show": return p("Back on the list", "তালিকায় ফিরেছেন");
    case "call": return p("Called", "ডাকা হয়েছে");
    case "uncall": return p("Call undone", "ডাকা বাতিল");
    case "back-to-waiting": return p("Back to waiting", "আবার অপেক্ষায়");
    case "emergency": return p("Emergency", "জরুরি");
    case "not-emergency": return p("Not an emergency", "জরুরি নয়");
    case "left-early": return p("Left early", "আগে চলে গেছেন");
    case "undo-left-early": return p("Came back", "ফিরে এসেছেন");
    case "paid": return b.method === "free" ? p("Free, nothing to pay", "ফ্রি, কিছু দিতে হবে না") : p(`Paid ${taka(lang, Number(b.amount))}, ${methodName(lang, String(b.method))}`, `${taka(lang, Number(b.amount))} পেয়েছেন, ${methodName(lang, String(b.method))}`);
    case "walk-in": return p("Walk-in added", "সরাসরি রোগী যোগ");
    case "book": if (!isIsoDate(b.date)) return p("Booking request", "বুকিং অনুরোধ");
      return p(`Booking request, ${longDate(lang, String(b.date))}, ${time(lang, String(b.time_slot))}`, `বুকিং অনুরোধ, ${longDate(lang, String(b.date))}, ${time(lang, String(b.time_slot))}`);
    default: return p("Change", "বদল");
  }
}
export const whoOf = (lang: Lang, c: Pick<Change, "label">) => `${c.label.serial ? `${digits(lang, c.label.serial)}. ` : ""}${c.label.name || pick(lang, "Patient", "রোগী")}`;
