// GET  /api/doctor/plan — the doctor's plan, this month's use, prices, where to
//      pay and their payments to BookMyDoc.
// POST /api/doctor/plan { plan, period, method, trx_id } — "I've paid": the
//      bKash/Nagad transaction ID goes to BookMyDoc staff, who confirm it.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { clinicNow } from "@/lib/booking/slots";
import { effectivePlan, limitOf, monthOf, monthUsage, paymentNumbers, planPrices, supportInfo, type PlanKey } from "@/lib/plans";

const MAX_PENDING = 3;

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const full = await has012(ctx.svc);
  const month = monthOf(clinicNow().date);
  const [prices, used, numbers, support, payments] = await Promise.all([
    planPrices(ctx.svc),
    monthUsage(ctx.svc, ctx.doctor.id, month),
    paymentNumbers(ctx.svc),
    supportInfo(ctx.svc),
    full
      ? ctx.svc.from("plan_payments").select("id, plan, period, amount, method, trx_id, status, note, starts_at, ends_at, created_at")
          .eq("doctor_id", ctx.doctor.id).order("created_at", { ascending: false }).limit(24)
      : Promise.resolve({ data: [] }),
  ]);
  const now = effectivePlan(ctx.doctor as { plan?: string | null; plan_until?: string | null });
  return NextResponse.json({
    full,
    plan: now.plan,
    until: now.until,
    ended: now.ended,
    month,
    used,
    limit: limitOf(prices, now.plan),
    prices,
    numbers,
    support,
    payments: payments.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("Paid plans open after the database update. Try again later.", 503);
  const body = await req.json().catch(() => null) as { plan?: unknown; period?: unknown; method?: unknown; trx_id?: unknown } | null;
  const plan = body?.plan === "starter" || body?.plan === "pro" ? (body.plan as Exclude<PlanKey, "free">) : null;
  const period = body?.period === "year" ? "year" : body?.period === "month" ? "month" : null;
  const method = body?.method === "nagad" ? "nagad" : body?.method === "bkash" ? "bkash" : null;
  const trx = typeof body?.trx_id === "string" ? body.trx_id.replace(/\s+/g, "").toUpperCase() : "";
  if (!plan || !period || !method) return bad("Choose a plan, how long, and how you paid.");
  if (!/^[A-Z0-9]{6,20}$/.test(trx)) return bad("Enter the transaction ID from the payment message. It has letters and numbers, like 9BG4RT2XLM.");

  const { count } = await ctx.svc.from("plan_payments").select("id", { count: "exact", head: true })
    .eq("doctor_id", ctx.doctor.id).eq("status", "pending");
  if ((count ?? 0) >= MAX_PENDING) return bad("You already have payments waiting to be checked. We'll confirm them soon.", 429);

  const prices = await planPrices(ctx.svc);
  const amount = prices[plan][period];
  const { data, error } = await ctx.svc.from("plan_payments")
    .insert({ doctor_id: ctx.doctor.id, plan, period, amount, method, trx_id: trx })
    .select("id, plan, period, amount, method, trx_id, status, note, starts_at, ends_at, created_at").single();
  if (error) {
    if (error.code === "23505") return bad("That transaction ID was already sent. If you think this is a mistake, call us.", 409);
    return bad("Couldn't send it. Try again.", 500);
  }
  return NextResponse.json({ payment: data });
}
