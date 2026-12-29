// Plans: Free (30 appointments a month), Starter (200), Pro (no limit).
// Prices and limits are BookMyDoc's settings (app_settings "plans"), with these
// defaults. A paid plan works until plan_until; after that the doctor is on
// Free again and nothing is cancelled or locked. Online, phone and walk-in
// patients all count. At the limit only new online bookings stop, for the rest
// of that month; the desk can still add patients.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";

type Db = ReturnType<typeof createServiceClient>;
export type PlanKey = "free" | "starter" | "pro";
export type PlanPrices = { free: { limit: number | null }; starter: { limit: number | null; month: number; year: number }; pro: { limit: number | null; month: number; year: number } };

export const DEFAULT_PLANS: PlanPrices = {
  free: { limit: 30 },
  starter: { limit: 200, month: 1000, year: 10000 },
  pro: { limit: null, month: 2000, year: 20000 },
};

export async function appSetting<T>(db: Db, key: string, fallback: T): Promise<T> {
  if (!(await has012(db))) return fallback;
  const { data } = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ? { ...fallback, ...(data.value as object) } as T : fallback;
}

export const planPrices = (db: Db) => appSetting<PlanPrices>(db, "plans", DEFAULT_PLANS);

/** BookMyDoc's own numbers: where doctors pay, and who they call for help. */
export const DEFAULT_PAYMENT_NUMBERS = { bkash: "01625995012", nagad: "01625995012" };
export const DEFAULT_SUPPORT = { phone: "01625995012", email: "" };
export type PaymentNumbers = typeof DEFAULT_PAYMENT_NUMBERS;
export type Support = typeof DEFAULT_SUPPORT;

/** Saved text values, with blanks filled from the defaults. */
async function textSetting<T extends Record<string, string>>(db: Db, key: string, fallback: T): Promise<T> {
  if (!(await has012(db))) return fallback;
  const { data } = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
  const saved = (data?.value ?? {}) as Record<string, unknown>;
  const out = { ...fallback } as Record<string, string>;
  for (const k of Object.keys(fallback)) if (typeof saved[k] === "string" && (saved[k] as string).trim()) out[k] = (saved[k] as string).trim();
  return out as T;
}
export const paymentNumbers = (db: Db) => textSetting(db, "payment_numbers", DEFAULT_PAYMENT_NUMBERS);
export const supportInfo = (db: Db) => textSetting(db, "support", DEFAULT_SUPPORT);

export const PLAN_NAMES: Record<PlanKey, string> = { free: "Free", starter: "Starter", pro: "Pro" };
export type Period = "month" | "year";

/**
 * When a confirmed payment's plan runs. Paying again for the plan you already
 * have adds to its end date; a different plan starts now.
 */
export function planWindow(d: PlanDoctor, plan: PlanKey, period: Period, now = new Date()) {
  const cur = effectivePlan(d, now);
  const start = cur.plan === plan && cur.until && new Date(cur.until) > now ? new Date(cur.until) : now;
  const end = new Date(start);
  if (period === "year") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return { starts_at: start.toISOString(), ends_at: end.toISOString() };
}

type PlanDoctor = { plan?: string | null; plan_until?: string | null };

/** The plan in force now. A paid plan past its end date counts as Free. */
export function effectivePlan(d: PlanDoctor, now = new Date()): { plan: PlanKey; until: string | null; ended: string | null } {
  const plan = (["free", "starter", "pro"].includes(d.plan ?? "") ? d.plan : "free") as PlanKey;
  if (plan === "free") return { plan, until: null, ended: null };
  if (d.plan_until && new Date(d.plan_until) <= now) return { plan: "free", until: null, ended: d.plan_until };
  return { plan, until: d.plan_until ?? null, ended: null };
}

export function limitOf(prices: PlanPrices, plan: PlanKey) {
  return prices[plan]?.limit ?? null;
}

/** "2026-12" for a YYYY-MM-DD date. */
export const monthOf = (iso: string) => iso.slice(0, 7);

function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** First day of the next month, YYYY-MM-DD. */
export function nextMonthStart(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

/** Appointments in a month (by visit date), not counting cancelled ones. */
export async function monthUsage(db: Db, doctorId: string, month: string) {
  const { from, to } = monthRange(month);
  const { count } = await db
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("doctor_id", doctorId)
    .gte("date", from)
    .lte("date", to)
    .neq("status", "cancelled");
  return count ?? 0;
}

/** Months (YYYY-MM) in which online booking is closed because the limit is reached. */
export async function fullMonths(db: Db, d: PlanDoctor & { id: string }, months: string[]) {
  const prices = await planPrices(db);
  const limit = limitOf(prices, effectivePlan(d).plan);
  if (limit === null) return new Set<string>();
  const uniq = [...new Set(months)];
  const counts = await Promise.all(uniq.map((m) => monthUsage(db, d.id, m)));
  return new Set(uniq.filter((_, i) => counts[i] >= limit));
}
