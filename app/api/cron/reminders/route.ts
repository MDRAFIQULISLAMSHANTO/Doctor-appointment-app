import { NextRequest, NextResponse } from "next/server";
import { has016 } from "@/lib/schema";
import { notifyTomorrow, smsConfigured } from "@/lib/sms";
import { createServiceClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const PAGE = 200;
const AT_ONCE = 8;
const STOP_AFTER = 270_000;

// GET /api/cron/reminders — one message the evening before a visit.
// Runs daily at 12:00 UTC (6 PM in Bangladesh) from vercel.json; Vercel sends
// "Authorization: Bearer CRON_SECRET". Each booking is marked before its
// message goes out, so running this twice never texts anyone twice. Without an
// SMS gateway it does nothing: the front desk's "phone them" list is for
// changes, not for everyone coming tomorrow.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  const db = createServiceClient();
  if (!smsConfigured() || !(await has016(db))) return NextResponse.json({ ok: true, sent: 0, skipped: "SMS is not set up" });

  const began = Date.now();
  const tomorrow = new Date(began + 6 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);
  // Booked in the last few hours: the booking message just said the same.
  const before = new Date(began - 4 * 3_600_000).toISOString();
  let sent = 0;
  while (Date.now() - began < STOP_AFTER) {
    const { data, error } = await db.from("appointments").select("id").eq("date", tomorrow).eq("status", "scheduled")
      .lt("created_at", before).or(`reminded_for.is.null,reminded_for.neq.${tomorrow}`).order("id").limit(PAGE);
    if (error) return NextResponse.json({ error: "Couldn't read tomorrow's bookings.", sent }, { status: 500 });
    if (!data?.length) return NextResponse.json({ ok: true, sent });
    for (let i = 0; i < data.length && Date.now() - began < STOP_AFTER; i += AT_ONCE) {
      const done = await Promise.all(data.slice(i, i + AT_ONCE).map(async ({ id }) => {
        const { data: mine, error: notMarked } = await db.from("appointments").update({ reminded_for: tomorrow }).eq("id", id).eq("status", "scheduled")
          .or(`reminded_for.is.null,reminded_for.neq.${tomorrow}`).select("id");
        if (notMarked) throw new Error(notMarked.message);
        if (!mine?.length) return 0;
        await notifyTomorrow(db, id);
        return 1;
      })).catch(() => null);
      if (!done) return NextResponse.json({ error: "Couldn't mark the bookings, so stopped.", sent }, { status: 500 });
      sent += done.reduce<number>((n, x) => n + x, 0);
    }
  }
  return NextResponse.json({ ok: true, sent, more: true });
}
