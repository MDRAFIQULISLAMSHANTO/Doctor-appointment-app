// GET  /api/schedule — the signed-in doctor's week and days off.
// POST /api/schedule — save the week: { schedule: Day[] }. A day can have a
// second session (an evening after a morning) once migration 012 has run.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { clinicNow, parseTime, plusDays } from "@/lib/booking/slots";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAME: Record<string, string> = { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };
const TIME = /^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/;
const SLOT_MINUTES = [10, 15, 20, 30, 45, 60];

type DayIn = { day_of_week?: unknown; is_open?: unknown; start_time?: unknown; end_time?: unknown; slot_minutes?: unknown; max_patients?: unknown; second_start?: unknown; second_end?: unknown };

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const full = await has012(ctx.svc);
  const [sched, blocked] = await Promise.all([
    ctx.svc.from("doctor_schedule").select("*").eq("doctor_id", ctx.doctor.id),
    ctx.svc.from("doctor_blocked_dates").select("*").eq("doctor_id", ctx.doctor.id)
      .gte("date", plusDays(clinicNow().date, -1)).order("date").limit(400),
  ]);
  return NextResponse.json({ schedule: sched.data ?? [], blocked_dates: blocked.data ?? [], full });
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => null) as { schedule?: DayIn[] } | null;
  if (!Array.isArray(body?.schedule)) return bad("Send the week's hours.");
  const full = await has012(ctx.svc);

  const rows: Record<string, unknown>[] = [];
  for (const s of body.schedule) {
    const day = String(s.day_of_week);
    if (!DAYS.includes(day)) continue;
    const name = DAY_NAME[day];
    const open = s.is_open === true;
    const start = typeof s.start_time === "string" && TIME.test(s.start_time) ? s.start_time : "9:00 AM";
    const end = typeof s.end_time === "string" && TIME.test(s.end_time) ? s.end_time : "5:00 PM";
    if (open && parseTime(end) <= parseTime(start)) return bad(`${name}: the closing time must be after the opening time.`);
    const slot = SLOT_MINUTES.includes(Number(s.slot_minutes)) ? Number(s.slot_minutes) : 30;
    const max = Math.min(200, Math.max(1, Math.round(Number(s.max_patients) || 20)));
    const row: Record<string, unknown> = { doctor_id: ctx.doctor.id, day_of_week: day, is_open: open, start_time: start, end_time: end, slot_minutes: slot, max_patients: max };

    if (full) {
      const a = typeof s.second_start === "string" && s.second_start ? s.second_start : null;
      const b = typeof s.second_end === "string" && s.second_end ? s.second_end : null;
      if (a || b) {
        if (!a || !b || !TIME.test(a) || !TIME.test(b)) return bad(`${name}: choose both times for the second session.`);
        if (open && parseTime(a) < parseTime(end)) return bad(`${name}: the second session must start after the first one ends.`);
        if (parseTime(b) <= parseTime(a)) return bad(`${name}: the second session must end after it starts.`);
      }
      row.second_start = a;
      row.second_end = b;
    }
    rows.push(row);
  }
  if (!rows.length) return bad("Send the week's hours.");

  const { error } = await ctx.svc.from("doctor_schedule").upsert(rows, { onConflict: "doctor_id,day_of_week" });
  if (error) return bad("Couldn't save the hours. Try again.", 500);
  return NextResponse.json({ success: true });
}
