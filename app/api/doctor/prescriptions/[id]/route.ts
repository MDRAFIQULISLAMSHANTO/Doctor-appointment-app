// GET /api/doctor/prescriptions/:id → earlier versions of one of this doctor's
// prescriptions, newest first. A correction never loses what was given before.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, toRx, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return bad("That prescription wasn't found.", 404);
  if (!(await has012(ctx.svc))) return NextResponse.json({ versions: [] });
  const { data, error } = await ctx.svc.from("prescription_history").select("id, snapshot, created_at").eq("prescription_id", id).eq("doctor_id", ctx.doctor.id).order("created_at", { ascending: false }).limit(20);
  if (error) return bad("Couldn't load the earlier versions.", 500);
  return NextResponse.json({ versions: ((data ?? []) as { id: string; created_at: string; snapshot: Parameters<typeof toRx>[0] }[]).map((v) => ({ id: v.id, replaced_at: v.created_at, rx: toRx(v.snapshot) })) });
}
