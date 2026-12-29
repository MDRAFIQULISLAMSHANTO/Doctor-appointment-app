// GET  /api/super-admin/payments — payments waiting to be checked, and the latest decided.
// POST /api/super-admin/payments { id, action: "confirm" | "reject", note? }
//      Confirming starts (or extends) the doctor's plan.
import { NextRequest, NextResponse } from "next/server";
import { getSuperAdmin, notAdmin } from "@/lib/admin";
import { has012 } from "@/lib/schema";
import { planWindow, type Period, type PlanKey } from "@/lib/plans";

const COLS = "id, doctor_id, plan, period, amount, method, trx_id, status, note, starts_at, ends_at, decided_at, decided_by, created_at, doctors(name, slug, phone, plan, plan_until)";

export async function GET() {
  const ctx = await getSuperAdmin();
  if (!ctx) return notAdmin();
  if (!(await has012(ctx.svc))) return NextResponse.json({ full: false, pending: [], decided: [] });
  const [pending, decided] = await Promise.all([
    ctx.svc.from("plan_payments").select(COLS).eq("status", "pending").order("created_at").limit(200),
    ctx.svc.from("plan_payments").select(COLS).neq("status", "pending").order("decided_at", { ascending: false }).limit(50),
  ]);
  return NextResponse.json({ full: true, pending: pending.data ?? [], decided: decided.data ?? [] });
}

export async function POST(req: NextRequest) {
  const ctx = await getSuperAdmin();
  if (!ctx) return notAdmin();
  if (!(await has012(ctx.svc))) return NextResponse.json({ error: "Run the database update first." }, { status: 503 });
  const body = await req.json().catch(() => null) as { id?: unknown; action?: unknown; note?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  const action = body?.action === "confirm" || body?.action === "reject" ? body.action : null;
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 200) : "";
  if (!id || !action) return NextResponse.json({ error: "Choose a payment and what to do." }, { status: 400 });
  if (action === "reject" && !note) return NextResponse.json({ error: "Say why, so the doctor knows (for example: no payment with this ID)." }, { status: 400 });

  const { data: pay } = await ctx.svc.from("plan_payments").select("id, doctor_id, plan, period, status").eq("id", id).maybeSingle();
  if (!pay) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
  if (pay.status !== "pending") return NextResponse.json({ error: "Someone already decided this payment." }, { status: 409 });
  const by = ctx.user.email ?? "admin";
  const decided_at = new Date().toISOString();

  if (action === "reject") {
    const { data, error } = await ctx.svc.from("plan_payments").update({ status: "rejected", note, decided_at, decided_by: by })
      .eq("id", id).eq("status", "pending").select("id");
    if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
    if (!data?.length) return NextResponse.json({ error: "Someone already decided this payment." }, { status: 409 });
    await ctx.svc.from("admin_actions").insert({ doctor_id: pay.doctor_id, action: "payment-rejected", detail: note, by_email: by });
    return NextResponse.json({ ok: true });
  }

  const { data: doc } = await ctx.svc.from("doctors").select("id, plan, plan_until").eq("id", pay.doctor_id).maybeSingle();
  if (!doc) return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  const win = planWindow(doc, pay.plan as PlanKey, pay.period as Period);

  // Claim the payment first, so two clicks can't add the time twice.
  const { data: claimed, error: claimErr } = await ctx.svc.from("plan_payments")
    .update({ status: "confirmed", decided_at, decided_by: by, starts_at: win.starts_at, ends_at: win.ends_at, note: note || null })
    .eq("id", id).eq("status", "pending").select("id");
  if (claimErr) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  if (!claimed?.length) return NextResponse.json({ error: "Someone already decided this payment." }, { status: 409 });

  const { error: docErr } = await ctx.svc.from("doctors").update({ plan: pay.plan, plan_until: win.ends_at }).eq("id", pay.doctor_id);
  if (docErr) {
    await ctx.svc.from("plan_payments").update({ status: "pending", decided_at: null, decided_by: null, starts_at: null, ends_at: null }).eq("id", id);
    return NextResponse.json({ error: "Couldn't update the doctor's plan. Try again." }, { status: 500 });
  }
  await ctx.svc.from("admin_actions").insert({ doctor_id: pay.doctor_id, action: "payment-confirmed", detail: `${pay.plan} until ${win.ends_at.slice(0, 10)}`, by_email: by });
  return NextResponse.json({ ok: true, ends_at: win.ends_at });
}
