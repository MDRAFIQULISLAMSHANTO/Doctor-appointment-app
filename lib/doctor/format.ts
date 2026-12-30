// Small formatting helpers for the doctor screens. Dates are the doctor's
// local dates (the browser's), written as YYYY-MM-DD.
import { dateOnly, digits, type Lang } from "@/lib/i18n";
import type { Patient, VisitStatus } from "./types";

export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return isoDate(dt);
}

export function nowSlot(d = new Date()) {
  let h = d.getHours();
  const period = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, "0")} ${period}`;
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const FULL = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function dayLabel(iso: string, today = isoDate()) {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  if (iso === addDays(today, 1)) return "Tomorrow";
  const [y, m, d] = iso.split("-").map(Number);
  return DAY.format(new Date(y, m - 1, d));
}

export function fullDate(iso: string | null | undefined) {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return FULL.format(new Date(y, m - 1, d));
}

/** "34 y · Female" — empty parts are skipped. */
export function ageSex(p: Pick<Patient, "age" | "gender"> | null | undefined) {
  if (!p) return "";
  const parts = [];
  if (p.age !== null && p.age !== undefined) parts.push(`${p.age} y`);
  if (p.gender) parts.push(p.gender[0].toUpperCase() + p.gender.slice(1));
  return parts.join(" · ");
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** 01712345678 → 01712-345678 (Bangladesh), other lengths unchanged. */
export function phoneLabel(phone: string | null | undefined) {
  if (!phone) return "";
  const d = phone.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("01")) return `${d.slice(0, 5)}-${d.slice(5)}`;
  if (d.length === 13 && d.startsWith("8801")) return `+880 ${d.slice(3, 7)}-${d.slice(7)}`;
  return phone;
}

export function money(amount: number | null | undefined, symbol: string) {
  return `${symbol}${Math.round(amount ?? 0).toLocaleString("en-IN")}`;
}

/** Status → the design-system status badge type (status is never colour alone: the label is always shown). */
export const STATUS_TYPE: Record<VisitStatus, "completed" | "pending" | "error" | "information" | "disabled"> = {
  scheduled: "information",
  "checked-in": "pending",
  "in-consultation": "pending",
  "checked-out": "completed",
  cancelled: "disabled",
  "no-show": "error",
  "left-early": "error",
};

/** A date in the screen's language: "27 Dec 2026" or "২৭ ডিসেম্বর, ২০২৬". */
export const dateText = (lang: Lang, iso: string | null | undefined) => (!iso ? "" : lang === "bn" ? dateOnly(lang, iso) : fullDate(iso));

/** Money in the screen's language and digits. */
export const moneyText = (lang: Lang, amount: number | null | undefined, symbol: string) => digits(lang, money(amount, symbol));
