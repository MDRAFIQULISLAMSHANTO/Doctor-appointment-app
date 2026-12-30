// English and Bangla, side by side. Every screen writes both versions where the
// words are used: t("Book an appointment", "অ্যাপয়েন্টমেন্ট বুক করুন"). The
// screen language follows the phone (or the button at the top); text messages
// follow the person. Printed prescriptions stay in English, with dosing in
// Bangla (see printRx).

export type Lang = "en" | "bn";
export const LANG_COOKIE = "lang";

export const isLang = (v: unknown): v is Lang => v === "en" || v === "bn";

/** The words for this language. */
export const pick = (lang: Lang, en: string, bn: string) => (lang === "bn" ? bn : en);

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
/** 2026 → ২০২৬ in Bangla; unchanged in English. */
export function digits(lang: Lang, v: string | number) {
  const s = String(v);
  return lang === "bn" ? s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : s;
}

/** ৳1,14,000 (Bangladeshi grouping); "Free" for 0 when asked. */
export function taka(lang: Lang, amount: number | null | undefined, opts: { free?: boolean } = {}) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "";
  if (opts.free && amount === 0) return pick(lang, "Free", "বিনামূল্যে");
  return `৳${digits(lang, new Intl.NumberFormat("en-IN").format(Math.round(amount)))}`;
}

/** Minutes since midnight from "7:40 PM". */
export function minutesOf(t: string) {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return NaN;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return h * 60 + Number(m[2]);
}

/** "7:40 PM" in English; "সন্ধ্যা ৭:৪০" in Bangla (the words the design uses). */
export function time(lang: Lang, t: string | null | undefined) {
  if (!t) return "";
  if (lang === "en") return t;
  const mins = minutesOf(t);
  if (!Number.isFinite(mins)) return t;
  const h = Math.floor(mins / 60);
  const part = h < 4 ? "রাত" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
  const clock = `${h % 12 || 12}:${String(mins % 60).padStart(2, "0")}`;
  return `${part} ${digits(lang, clock)}`;
}

/** "10:00 AM to 1:00 PM" / "সকাল ১০:০০ থেকে দুপুর ১:০০". */
export const timeRange = (lang: Lang, from: string, to: string) => pick(lang, `${from} to ${to}`, `${time(lang, from)} থেকে ${time(lang, to)}`);

const utc = (iso: string) => new Date(iso.slice(0, 10) + "T00:00:00Z");
const fmt = (lang: Lang, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { timeZone: "UTC", ...o });

/** "Sunday, 27 December" (with the year when asked). */
export function longDate(lang: Lang, iso: string, opts: { year?: boolean; weekday?: boolean } = {}) {
  return fmt(lang, { weekday: opts.weekday === false ? undefined : "long", day: "numeric", month: "long", year: opts.year ? "numeric" : undefined }).format(utc(iso));
}

/** "27 December 2026". */
export const dateOnly = (lang: Lang, iso: string) => fmt(lang, { day: "numeric", month: "long", year: "numeric" }).format(utc(iso));

/** "Thursday" / "বৃহস্পতিবার". */
export const weekday = (lang: Lang, iso: string) => fmt(lang, { weekday: "long" }).format(utc(iso));

/** "27 Dec" / "২৭ ডিসেম্বর". */
export const dayMonth = (lang: Lang, iso: string) => fmt(lang, { day: "numeric", month: lang === "bn" ? "long" : "short" }).format(utc(iso));

/** "December" / "ডিসেম্বর". */
export const monthName = (lang: Lang, iso: string) => fmt(lang, { month: "long" }).format(utc(iso));

/** "Sat" … "Fri" short weekday names, Saturday first as in Bangladesh. */
export const WEEK_KEYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"] as const;
const DAY_EN: Record<string, [string, string]> = {
  Sat: ["Saturday", "Sat"], Sun: ["Sunday", "Sun"], Mon: ["Monday", "Mon"], Tue: ["Tuesday", "Tue"], Wed: ["Wednesday", "Wed"], Thu: ["Thursday", "Thu"], Fri: ["Friday", "Fri"],
};
const DAY_BN: Record<string, [string, string]> = {
  Sat: ["শনিবার", "শনি"], Sun: ["রবিবার", "রবি"], Mon: ["সোমবার", "সোম"], Tue: ["মঙ্গলবার", "মঙ্গল"], Wed: ["বুধবার", "বুধ"], Thu: ["বৃহস্পতিবার", "বৃহঃ"], Fri: ["শুক্রবার", "শুক্র"],
};
export const dayName = (lang: Lang, key: string, short = false) => (lang === "bn" ? DAY_BN : DAY_EN)[key]?.[short ? 1 : 0] ?? key;

/** "Today" / "Tomorrow" / the weekday and date. */
export function relativeDay(lang: Lang, iso: string, today: string) {
  const tomorrow = new Date(utc(today).getTime() + 86_400_000).toISOString().slice(0, 10);
  if (iso === today) return pick(lang, `Today, ${longDate(lang, iso)}`, `আজ, ${longDate(lang, iso)}`);
  if (iso === tomorrow) return pick(lang, `Tomorrow, ${longDate(lang, iso)}`, `আগামীকাল, ${longDate(lang, iso)}`);
  return longDate(lang, iso);
}

/** Female / নারী and so on. */
export function sexLabel(lang: Lang, g: string | null | undefined) {
  if (!g) return "";
  const m: Record<string, [string, string]> = { female: ["female", "নারী"], male: ["male", "পুরুষ"], other: ["other", "অন্যান্য"] };
  const v = m[g.toLowerCase()];
  return v ? pick(lang, v[0], v[1]) : g;
}

/** "52, female" / "৫২, নারী". */
export function ageSexLabel(lang: Lang, age: number | null | undefined, sex: string | null | undefined) {
  return [age !== null && age !== undefined ? digits(lang, age) : "", sexLabel(lang, sex)].filter(Boolean).join(", ");
}

/** 01700000014 → 01700-000014. */
export function phoneText(phone: string | null | undefined) {
  if (!phone) return "";
  const d = phone.replace(/\D/g, "").replace(/^880(?=1)/, "0");
  return d.length === 11 && d.startsWith("01") ? `${d.slice(0, 5)}-${d.slice(5)}` : phone;
}
