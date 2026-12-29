// The chamber's costs, so Reports can show what the doctor kept.
// POST   /api/doctor/costs { date, category, note?, amount }
// DELETE /api/doctor/costs?id=
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { clinicNow, isIsoDate, plusDays } from "@/lib/booking/slots";

const COST_CATEGORIES = ["rent", "staff", "supplies", "bills", "other"] as const;

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("Costs open after the database update.", 503);
  const body = await req.json().catch(() => null) as { date?: unknown; category?: unknown; note?: unknown; amount?: unknown } | null;
  const today = clinicNow().date;
  const date = isIsoDate(body?.date) && body.date <= plusDays(today, 31) && body.date >= plusDays(today, -730) ? body.date : null;
  const category = typeof body?.category === "string" && (COST_CATEGORIES as readonly string[]).includes(body.category) ? body.category : null;
  const amount = Number(body?.amount);
  const note = typeof body?.note === "string" ? body.note.trim().replace(/\s+/g, " ").slice(0, 120) || null : null;
  if (!date) return bad("Choose the date of the cost.");
  if (!category) return bad("Choose what the cost was for.");
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) return bad("Enter the amount in whole taka.");
  const { data, error } = await ctx.svc.from("costs").insert({ doctor_id: ctx.doctor.id, date, category, note, amount })
    .select("id, date, category, note, amount").single();
  if (error) return bad("Couldn't save. Try again.", 500);
  return NextResponse.json({ cost: data }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return bad("Choose a cost.");
  const { data, error } = await ctx.svc.from("costs").delete().eq("id", id).eq("doctor_id", ctx.doctor.id).select("id");
  if (error) return bad("Couldn't delete. Try again.", 500);
  if (!data?.length) return bad("That cost wasn't found.", 404);
  return NextResponse.json({ ok: true });
}
