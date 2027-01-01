// Shapes and words the desk screens share (also used by the doctor's Bookings).
import { change, type Reply } from "@/lib/offline/store";
import { CAN_WAIT, type ChangeLabel } from "@/lib/offline/types";
import type { BadgeColor } from "@/components/ds";
import { pick, taka, type Lang } from "@/lib/i18n";

export type DeskVisit = {
  id: string; date: string; serial: number | null; time: string; status: string; session: number; emergency: boolean; called_at: string | null;
  paid_amount: number | null; paid_method: string | null; fee: number | null; online: boolean; service: string | null; walk_in: boolean;
  cancel_reason: string | null; cancelled_by: string | null; needs_new_day: boolean;
  name: string; phone: string | null; code: string | null; age: number | null; gender: string | null;
  /** Changed on this device and not sent yet. */
  unsynced?: boolean;
};
export type DeskFee = { id: string; name: string; fee: number | null };
export type DeskSession = { n: 1 | 2; start: string; end: string; off: boolean };
export type DeskCall = { id: string; appointment_id: string | null; to_phone: string; kind: string; body: string; status: string; created_at: string };
export type DeskData = {
  full: boolean; date: string; minutes: number; sms: boolean;
  me: { name: string; doctor: boolean }; doctor: { name: string; slug: string; currency: string };
  fees: DeskFee[]; sessions: DeskSession[]; closed: { session: number; closed_at: string; closed_by: string | null; summary: Record<string, unknown> }[];
  visits: DeskVisit[]; need_new_day: DeskVisit[]; calls: DeskCall[];
};

const STATUS: Record<string, [string, string, BadgeColor]> = {
  scheduled: ["Booked", "বুক করা", "gray"],
  "checked-in": ["Waiting", "অপেক্ষায়", "orange"],
  "in-consultation": ["With doctor", "চিকিৎসকের কাছে", "blue"],
  "checked-out": ["Done", "দেখা শেষ", "green"],
  "no-show": ["Didn't come", "আসেননি", "red"],
  cancelled: ["Cancelled", "বাতিল", "red"],
  "left-early": ["Left early", "আগে চলে গেছেন", "red"],
};
export const statusOf = (lang: Lang, s: string) => ({ label: STATUS[s] ? pick(lang, STATUS[s][0], STATUS[s][1]) : s, color: STATUS[s]?.[2] ?? ("gray" as BadgeColor) });

export const methodName = (lang: Lang, m: string) =>
  ({ cash: pick(lang, "cash", "নগদ"), bkash: pick(lang, "bKash", "বিকাশ"), nagad: pick(lang, "Nagad", "নগদ (Nagad)"), free: pick(lang, "free", "ফ্রি") })[m] ?? m;

export const sessionName = (lang: Lang, n: number) => (n === 2 ? pick(lang, "Second session", "দ্বিতীয় সেশন") : pick(lang, "First session", "প্রথম সেশন"));

export const paidText = (lang: Lang, v: Pick<DeskVisit, "paid_amount" | "paid_method">) =>
  !v.paid_method ? "" : v.paid_method === "free" ? pick(lang, "Free, nothing to pay", "ফ্রি, কিছু দিতে হবে না") : pick(lang, `Paid ${taka(lang, v.paid_amount)} ${methodName(lang, v.paid_method)}`, `${taka(lang, v.paid_amount)} পেয়েছেন, ${methodName(lang, v.paid_method)}`);

/** The desk API answers in English; these are the same messages in Bangla. */
const BN: Record<string, string> = {
  "This opens after the database update.": "ডাটাবেস আপডেটের পর এটি চালু হবে।",
  "Enter the patient's name.": "রোগীর নাম লিখুন।",
  "Enter the patient's mobile number, like 01XXXXXXXXX.": "রোগীর মোবাইল নম্বর লিখুন, যেমন 01XXXXXXXXX।",
  "That patient wasn't found.": "রোগীকে পাওয়া যায়নি।",
  "That booking wasn't found.": "বুকিংটি পাওয়া যায়নি।",
  "Choose a day and time.": "দিন ও সময় বেছে নিন।",
  "The chamber is closed that day. Choose another.": "সেদিন চেম্বার বন্ধ। অন্য দিন বেছে নিন।",
  "That time was just taken. Choose another.": "এইমাত্র সময়টি নেওয়া হয়েছে। অন্য সময় বেছে নিন।",
  "Someone already changed this patient. The list is up to date now.": "অন্য কেউ এর মধ্যে বদলেছেন। তালিকা এখন ঠিক আছে।",
  "Someone already changed this booking. The list is up to date now.": "অন্য কেউ এর মধ্যে বদলেছেন। তালিকা এখন ঠিক আছে।",
  "Someone already changed this fee. The list is up to date now.": "অন্য কেউ এই ফি বদলেছেন। তালিকা এখন ঠিক আছে।",
  "That patient isn't on today's list.": "এই রোগী আজকের তালিকায় নেই।",
  "This fee is already saved.": "এই ফি আগেই রাখা হয়েছে।",
  "This fee is already taken. Ask the doctor to change it.": "ফি আগেই নেওয়া হয়েছে। বদলাতে চিকিৎসককে বলুন।",
  "Choose how they paid.": "কীভাবে দিয়েছেন বেছে নিন।",
  "Enter the amount in whole taka.": "টাকার পরিমাণ লিখুন।",
  "Say why the fee is different.": "ফি কেন আলাদা, কারণ দিন।",
  "Say why, so patients know.": "কারণ লিখুন, রোগীরা দেখবেন।",
  "This session is already closed.": "এই সেশন আগেই বন্ধ করা হয়েছে।",
  "Someone is still with the doctor. Finish that visit, or send them back to waiting, then close.": "একজন এখনও চিকিৎসকের কাছে। ভিজিট শেষ করুন বা অপেক্ষায় ফেরত পাঠান, তারপর বন্ধ করুন।",
  "That time is no longer free. Book a new time instead.": "সময়টি আর খালি নেই। নতুন সময় বুক করুন।",
  "Only a booking that hasn't started can be moved.": "শুরু হয়নি এমন বুকিংই সরানো যায়।",
  "This booking can't be cancelled now.": "এই বুকিং এখন বাতিল করা যাবে না।",
  "Your access to this desk has ended. Ask the doctor for a new link.": "এই ডেস্কে আপনার প্রবেশ শেষ। চিকিৎসকের কাছে নতুন লিংক চান।",
  "Money was given back for this visit. Ask the doctor, or add the patient again.": "এই ভিজিটের টাকা ফেরত দেওয়া হয়েছে। চিকিৎসককে বলুন, বা রোগীকে আবার যোগ করুন।",
  "Only the doctor can do this.": "এটি শুধু চিকিৎসক করতে পারেন।",
  "Someone already chose. The list is up to date now.": "অন্য কেউ এর মধ্যে বেছেছেন। তালিকা এখন ঠিক আছে।",
  "This was saved more than 3 days ago, so it wasn't added. Check it with the doctor.": "৩ দিনের বেশি আগে রাখা, তাই যোগ হয়নি। চিকিৎসকের সাথে দেখে নিন।",
  "This visit isn't open, so no fee can be taken.": "এই ভিজিট খোলা নেই, তাই ফি নেওয়া যাবে না।",
  "No internet. This needs it, try again when you're back online.": "ইন্টারনেট নেই। এর জন্য ইন্টারনেট লাগবে, সংযোগ ফিরলে আবার চেষ্টা করুন।",
  "Only the doctor can give money back for a finished visit.": "শেষ হওয়া ভিজিটের টাকা শুধু চিকিৎসক ফেরত দিতে পারেন।",
};
export function deskError(lang: Lang, error: unknown) {
  const en = typeof error === "string" && error ? error : "";
  if (lang === "en") return en || "Couldn't save. Try again.";
  if (BN[en]) return BN[en];
  const listed = en.match(/^(.+) is already on today's list\.$/);
  if (listed) return `${listed[1]} আগে থেকেই আজকের তালিকায় আছেন।`;
  const booked = en.match(/^(.+) is already booked that day/);
  if (booked) return `${booked[1]}-এর সেদিন আগে থেকেই বুকিং আছে।`;
  return "করা যায়নি। আবার চেষ্টা করুন।";
}

export const NO_INTERNET = "No internet. This needs it, try again when you're back online.";

/** What can wait is saved on the device when there is no internet (lib/offline); the rest needs it. */
export async function deskPost(body: Record<string, unknown>, label?: ChangeLabel): Promise<Reply> {
  if ((CAN_WAIT as readonly unknown[]).includes(body.action)) return change("desk", body, label);
  try {
    const r = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { ok: r.ok, status: r.status, json: await r.json().catch(() => ({})) };
  } catch {
    return { ok: false, status: 0, json: { error: NO_INTERNET } };
  }
}
