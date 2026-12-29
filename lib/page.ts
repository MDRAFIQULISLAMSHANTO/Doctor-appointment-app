// The parts of a doctor's public page the doctor fills in themselves, and the
// rules for cleaning what the "My page" editor sends. Shared by the editor,
// the API and the page, so the three never disagree.

export type Contact = { id: string; label: string; phone: string; whatsapp: boolean };
export type OtherChamber = { id: string; name: string; address: string; landmark: string; phone: string; hours: string; map_url: string };
export type Education = { id: string; title: string; place: string; year: string };
export type PageSection = { id: string; title: string; body: string };

/** Page colours. Each passes 4.5:1 with white text, so buttons stay readable. */
export const PAGE_COLOURS = [
  { hex: "#1e6fd9", en: "BookMyDoc blue", bn: "বুকমাইডক নীল" },
  { hex: "#0f766e", en: "Teal", bn: "টিল" },
  { hex: "#15803d", en: "Green", bn: "সবুজ" },
  { hex: "#4f46e5", en: "Indigo", bn: "ইন্ডিগো" },
  { hex: "#7c3aed", en: "Violet", bn: "বেগুনি" },
  { hex: "#be123c", en: "Rose", bn: "গোলাপি" },
  { hex: "#b45309", en: "Amber", bn: "অ্যাম্বার" },
  { hex: "#334155", en: "Slate", bn: "স্লেট" },
] as const;

export const LIMITS = { contacts: 6, chambers: 4, education: 10, sections: 6, expertise: 16, languages: 6 } as const;

const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const long = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const id = (v: unknown, i: number) => (typeof v === "string" && /^[a-z0-9-]{1,40}$/i.test(v) ? v : `x${Date.now().toString(36)}${i}`);
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
export const phoneDigits = (v: unknown) => (typeof v === "string" ? v.replace(/[^\d+]/g, "").slice(0, 16) : "");

/** Only http(s) links; Google Maps short links and full links both pass. */
export function cleanUrl(v: unknown): string {
  const t = s(v, 500);
  if (!t) return "";
  try {
    const u = new URL(t);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export const cleanContacts = (v: unknown): Contact[] =>
  arr(v).map((c, i) => ({ id: id(c.id, i), label: s(c.label, 40), phone: phoneDigits(c.phone), whatsapp: c.whatsapp === true }))
    .filter((c) => c.phone.replace(/\D/g, "").length >= 6).slice(0, LIMITS.contacts);

export const cleanChambers = (v: unknown): OtherChamber[] =>
  arr(v).map((c, i) => ({ id: id(c.id, i), name: s(c.name, 120), address: s(c.address, 240), landmark: s(c.landmark, 160), phone: phoneDigits(c.phone), hours: s(c.hours, 160), map_url: cleanUrl(c.map_url) }))
    .filter((c) => c.name || c.address).slice(0, LIMITS.chambers);

export const cleanEducation = (v: unknown): Education[] =>
  arr(v).map((e, i) => ({ id: id(e.id, i), title: s(e.title, 120), place: s(e.place, 160), year: s(e.year, 12) }))
    .filter((e) => e.title).slice(0, LIMITS.education);

export const cleanSections = (v: unknown): PageSection[] =>
  arr(v).map((x, i) => ({ id: id(x.id, i), title: s(x.title, 80), body: long(x.body, 2000) }))
    .filter((x) => x.title && x.body).slice(0, LIMITS.sections);

export const cleanTags = (v: unknown, max: number, each = 40): string[] =>
  [...new Set((Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => s(x, each)).filter(Boolean))].slice(0, max);

export const isPageColour = (v: unknown): v is string => typeof v === "string" && PAGE_COLOURS.some((c) => c.hex === v.toLowerCase());

/** Initials for a photo-less avatar: "Dr. Farhana Karim" → "FK". */
export function initialsOf(name: string) {
  const parts = name.replace(/^(dr|prof|professor|assoc\.? prof)\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase() || "D";
}
