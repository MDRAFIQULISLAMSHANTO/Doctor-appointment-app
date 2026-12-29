// GET   /api/super-admin/settings — plan prices and limits, payment numbers, support contact.
// PATCH /api/super-admin/settings { plans?, payment_numbers?, support? }
import { NextRequest, NextResponse } from "next/server";
import { getSuperAdmin, notAdmin } from "@/lib/admin";
import { has012 } from "@/lib/schema";
import { paymentNumbers, planPrices, supportInfo, type PlanPrices } from "@/lib/plans";

const PHONE = /^01[3-9]\d{8}$/;
const money = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1_000_000 ? (v as number) : null);
const limit = (v: unknown) => (v === null ? null : Number.isInteger(v) && (v as number) > 0 && (v as number) <= 100_000 ? (v as number) : undefined);

export async function GET() {
  const ctx = await getSuperAdmin();
  if (!ctx) return notAdmin();
  const [plans, numbers, support] = await Promise.all([planPrices(ctx.svc), paymentNumbers(ctx.svc), supportInfo(ctx.svc)]);
  return NextResponse.json({ full: await has012(ctx.svc), plans, payment_numbers: numbers, support });
}

export async function PATCH(req: NextRequest) {
  const ctx = await getSuperAdmin();
  if (!ctx) return notAdmin();
  if (!(await has012(ctx.svc))) return NextResponse.json({ error: "Run the database update first." }, { status: 503 });
  const body = await req.json().catch(() => null) as { plans?: PlanPrices; payment_numbers?: { bkash?: unknown; nagad?: unknown }; support?: { phone?: unknown; email?: unknown } } | null;
  if (!body) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const rows: { key: string; value: unknown; updated_at: string }[] = [];
  const now = new Date().toISOString();

  if (body.plans) {
    const p = body.plans;
    const free = limit(p.free?.limit);
    const sl = limit(p.starter?.limit), pl = limit(p.pro?.limit);
    const sm = money(p.starter?.month), sy = money(p.starter?.year), pm = money(p.pro?.month), py = money(p.pro?.year);
    if (free === undefined || free === null || sl === undefined || pl === undefined || sm === null || sy === null || pm === null || py === null) {
      return NextResponse.json({ error: "Check the prices and limits: whole numbers only. Free needs a limit; leave Pro's empty for no limit." }, { status: 400 });
    }
    rows.push({ key: "plans", value: { free: { limit: free }, starter: { limit: sl, month: sm, year: sy }, pro: { limit: pl, month: pm, year: py } }, updated_at: now });
  }
  if (body.payment_numbers) {
    const b = String(body.payment_numbers.bkash ?? "").replace(/\D/g, ""), n = String(body.payment_numbers.nagad ?? "").replace(/\D/g, "");
    if ((b && !PHONE.test(b)) || (n && !PHONE.test(n))) return NextResponse.json({ error: "Payment numbers look like 01XXXXXXXXX." }, { status: 400 });
    rows.push({ key: "payment_numbers", value: { bkash: b, nagad: n }, updated_at: now });
  }
  if (body.support) {
    const phone = String(body.support.phone ?? "").replace(/\D/g, "");
    const email = String(body.support.email ?? "").trim().toLowerCase();
    if (phone && !PHONE.test(phone)) return NextResponse.json({ error: "The support phone looks like 01XXXXXXXXX." }, { status: 400 });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Check the support email." }, { status: 400 });
    rows.push({ key: "support", value: { phone, email }, updated_at: now });
  }
  if (!rows.length) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const { error } = await ctx.svc.from("app_settings").upsert(rows, { onConflict: "key" });
  if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
