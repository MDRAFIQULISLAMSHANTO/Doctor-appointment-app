// GET /api/slots?doctor_id=…&date=YYYY-MM-DD → that day's time slots.
// `available` is false when booked; `past` marks times already gone by.
import { NextRequest, NextResponse } from "next/server";
import { daySlots } from "@/lib/booking/server";
import { isIsoDate } from "@/lib/booking/slots";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const doctorId = req.nextUrl.searchParams.get("doctor_id");
  const date = req.nextUrl.searchParams.get("date");
  if (!doctorId || !isIsoDate(date)) return NextResponse.json({ error: "doctor_id and date required" }, { status: 400 });
  const day = await daySlots(await createClient(), doctorId, date);
  return NextResponse.json(day.closed ? { slots: [], closed: true } : { slots: day.slots, schedule: day.schedule });
}
