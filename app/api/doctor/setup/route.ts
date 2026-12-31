// GET  /api/doctor/setup — what's left before patients can book the doctor well.
// POST /api/doctor/setup { shared?: true, hidden?: boolean } — remember that the
//      doctor shared their page, or hid the list.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { feesOf } from "@/lib/fees";

type Setup = { shared?: boolean; hidden?: boolean };

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const d = ctx.doctor;
  const { count } = await ctx.svc.from("doctor_schedule").select("id", { count: "exact", head: true }).eq("doctor_id", d.id).eq("is_open", true);
  const setup = (d.setup ?? {}) as Setup;
  return NextResponse.json({
    hidden: !!setup.hidden,
    steps: {
      photo: !!d.photo_url,
      hours: (count ?? 0) > 0,
      fees: feesOf(d as { fees?: unknown; services?: unknown }).some((f) => f.fee !== null),
      chamber: !!(d.chamber_name || d.hospital || d.address),
      published: d.published !== false,
      shared: !!setup.shared,
    },
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => null) as Setup | null;
  if (!body) return bad("Nothing to save.");
  if (!(await has012(ctx.svc))) return NextResponse.json({ ok: true, saved: false });
  const setup = { ...((ctx.doctor.setup ?? {}) as Setup) };
  if (body.shared === true) setup.shared = true;
  if (typeof body.hidden === "boolean") setup.hidden = body.hidden;
  const { error } = await ctx.svc.from("doctors").update({ setup }).eq("id", ctx.doctor.id);
  if (error) return bad("Couldn't save. Try again.", 500);
  return NextResponse.json({ ok: true, saved: true });
}
