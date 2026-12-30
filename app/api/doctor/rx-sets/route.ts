// Saved prescription sets: the doctor's usual medicines, tests and advice for
// a condition, used again with one tap.
// GET → { sets } · POST { id?, name, medicines, investigations, advice } · DELETE ?id=…
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { normaliseMedicines } from "@/lib/doctor/types";
import { has012 } from "@/lib/schema";

const COLS = "id, name, medicines, investigations, advice";
const MAX_SETS = 100;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const shape = (r: any) => ({ ...r, medicines: normaliseMedicines(r.medicines) });

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return NextResponse.json({ sets: [], ready: false });
  const { data, error } = await ctx.svc.from("rx_sets").select(COLS).eq("doctor_id", ctx.doctor.id).order("name").limit(MAX_SETS);
  if (error) return bad("Couldn't load your saved sets.", 500);
  return NextResponse.json({ sets: (data ?? []).map(shape), ready: true });
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("Saved sets open after the database update.", 503);
  const body = await req.json().catch(() => ({}));
  const name = text(body.name, 80);
  const row = { doctor_id: ctx.doctor.id, name, medicines: normaliseMedicines(body.medicines).slice(0, 40), investigations: text(body.investigations, 4000), advice: text(body.advice, 4000), updated_at: new Date().toISOString() };
  if (!name) return bad("Give the set a name, like the condition it's for.");
  if (!row.medicines.length && !row.investigations && !row.advice) return bad("Add a medicine, test or advice first.");
  if (isId(body.id)) {
    const { data, error } = await ctx.svc.from("rx_sets").update(row).eq("id", body.id).eq("doctor_id", ctx.doctor.id).select(COLS).maybeSingle();
    if (error) return bad("Couldn't save the set. Try again.", 500);
    return data ? NextResponse.json({ set: shape(data) }) : bad("That set wasn't found.", 404);
  }
  const { count } = await ctx.svc.from("rx_sets").select("id", { count: "exact", head: true }).eq("doctor_id", ctx.doctor.id);
  if ((count ?? 0) >= MAX_SETS) return bad(`You can keep ${MAX_SETS} sets. Delete one you don't use.`, 409);
  const { data, error } = await ctx.svc.from("rx_sets").insert(row).select(COLS).single();
  if (error) return bad("Couldn't save the set. Try again.", 500);
  return NextResponse.json({ set: shape(data) }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const id = req.nextUrl.searchParams.get("id");
  if (!isId(id)) return bad("Choose a set.");
  const { error } = await ctx.svc.from("rx_sets").delete().eq("id", id).eq("doctor_id", ctx.doctor.id);
  if (error) return bad("Couldn't delete the set. Try again.", 500);
  return NextResponse.json({ ok: true });
}
