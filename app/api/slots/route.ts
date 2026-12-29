// GET /api/slots?doctor_id=…&date=YYYY-MM-DD → that day's time slots, grouped
// by session, and the serial the next booking in each session would get.
// `available` is false when booked; `past` marks times already gone by.
import { NextRequest, NextResponse } from "next/server";
import { daySlots } from "@/lib/booking/server";
import { isIsoDate, sessionsOf } from "@/lib/booking/slots";
import { has012 } from "@/lib/schema";
import { createServiceClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const doctorId = req.nextUrl.searchParams.get("doctor_id");
  const date = req.nextUrl.searchParams.get("date");
  if (!doctorId || !/^[0-9a-f-]{36}$/i.test(doctorId) || !isIsoDate(date)) return NextResponse.json({ error: "doctor_id and date required" }, { status: 400 });
  const db = createServiceClient();
  const day = await daySlots(db, doctorId, date);
  if (day.closed) return NextResponse.json({ slots: [], sessions: [], closed: true });

  const v12 = await has012(db);
  const { data } = await db
    .from("appointments")
    .select(v12 ? "serial_number, session" : "serial_number")
    .eq("doctor_id", doctorId)
    .eq("date", date)
    .limit(1000);
  const top = new Map<number, number>();
  for (const r of (data ?? []) as unknown as { serial_number: number | null; session?: number | null }[]) {
    const s = v12 ? (r.session ?? 1) : 1;
    top.set(s, Math.max(top.get(s) ?? 0, r.serial_number ?? 0));
  }
  const sessions = sessionsOf(day.schedule)
    .filter((s) => !day.closedSessions.includes(s.n))
    .map((s) => ({ ...s, next_serial: (top.get(v12 ? s.n : 1) ?? 0) + 1 }));
  return NextResponse.json({ slots: day.slots, sessions, schedule: day.schedule }, { headers: { "Cache-Control": "no-store" } });
}
