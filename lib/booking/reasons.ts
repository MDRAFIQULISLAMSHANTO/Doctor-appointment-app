// Why a booking was cancelled, in words. The database keeps a short code
// ("doctor-away", or "other: note"), or the doctor's own sentence from a day off.
import { pick, type Lang } from "@/lib/i18n";

const WORDS: Record<string, [string, string]> = {
  "patient-phone": ["You asked by phone", "আপনি ফোনে বলেছিলেন"],
  "patient-chamber": ["You asked at the chamber", "আপনি চেম্বারে বলেছিলেন"],
  "doctor-away": ["The doctor isn't available", "চিকিৎসক থাকতে পারছেন না"],
  "chamber-closed": ["The chamber is closed", "চেম্বার বন্ধ"],
  duplicate: ["It was booked twice", "একই বুকিং দুবার হয়েছিল"],
  better: ["Feeling better", "এখন ভালো আছেন"],
  "cant-make-it": ["Couldn't come at that time", "ঐ সময়ে আসা সম্ভব হয়নি"],
  mistake: ["Booked by mistake", "ভুল করে বুক হয়েছিল"],
  "other-doctor": ["Seeing another doctor", "অন্য চিকিৎসক দেখাচ্ছেন"],
};
/** The same codes as the chamber says them. */
const CHAMBER: Record<string, [string, string]> = {
  "patient-phone": ["Patient asked by phone", "রোগী ফোনে বলেছেন"],
  "patient-chamber": ["Patient asked at the chamber", "রোগী চেম্বারে বলেছেন"],
  "doctor-away": ["Doctor unavailable", "চিকিৎসক থাকতে পারছেন না"],
  "chamber-closed": ["Chamber closed", "চেম্বার বন্ধ"],
  duplicate: ["Booked twice", "দুবার বুক হয়েছে"],
  other: ["Other", "অন্য কারণ"],
};

export function reasonText(lang: Lang, raw: string | null | undefined, forChamber = false) {
  if (!raw) return "";
  const [code, ...rest] = raw.split(": ");
  const note = rest.join(": ");
  const w = (forChamber ? CHAMBER[code] : null) ?? WORDS[code];
  if (w) return note ? `${pick(lang, w[0], w[1])}: ${note}` : pick(lang, w[0], w[1]);
  if (code === "other") return note;
  return raw;
}
