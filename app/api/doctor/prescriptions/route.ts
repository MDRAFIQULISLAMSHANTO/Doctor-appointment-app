import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { saveRx } from "@/lib/doctor/saveRx";

// POST /api/doctor/prescriptions → { prescription, visit, remarksSaved }. Body: see lib/doctor/saveRx
export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  const r = await saveRx({ ctx, name: ctx.doctor.name, isDoctor: true }, body ?? {});
  return r.ok ? NextResponse.json(r) : bad(r.error, r.status);
}
