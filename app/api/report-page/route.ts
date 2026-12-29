// POST /api/report-page { doctor_id, reason, details } — someone thinks a
// doctor's public page is wrong (Patient journey 1.32). Stored for the
// BookMyDoc team; nothing is shown to the doctor.
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";

const REASONS = new Set(["details", "contact", "not-doctor", "other"]);
const recent = new Map<string, number>();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const doctorId = typeof body.doctor_id === "string" ? body.doctor_id.slice(0, 60) : "";
  const reason = typeof body.reason === "string" && REASONS.has(body.reason) ? body.reason : "";
  if (!doctorId || !reason) return NextResponse.json({ error: "Choose what is wrong." }, { status: 400 });

  // One report a minute from one address is plenty.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `${ip}:${doctorId}`;
  if ((recent.get(key) ?? 0) > Date.now() - 60_000) return NextResponse.json({ ok: true });
  recent.set(key, Date.now());
  if (recent.size > 5000) recent.clear();

  const db = createServiceClient();
  if (!(await has012(db))) return NextResponse.json({ ok: true });
  const { data: doc } = await db.from("doctors").select("id").eq("id", doctorId).maybeSingle();
  if (!doc) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  const details = typeof body.details === "string" ? body.details.trim().slice(0, 1000) || null : null;
  const { error } = await db.from("page_reports").insert({ doctor_id: doctorId, reason, details });
  if (error) return NextResponse.json({ error: "Couldn't send it. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
