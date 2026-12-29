// GET /b/<token>/calendar — the visit as a calendar file ("Add to calendar").
import { NextRequest } from "next/server";
import { findByToken } from "@/lib/booking/manage";
import { parseTime } from "@/lib/booking/slots";
import { SITE } from "@/lib/sms";
import { createServiceClient } from "@/lib/supabase/server";

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await findByToken(createServiceClient(), token);
  if (!found) return new Response("Not found", { status: 404 });
  const { a, d } = found;
  const mins = parseTime(a.time_slot);
  // Dhaka is UTC+6 all year.
  const start = new Date(Date.parse(`${a.date}T00:00:00Z`) + (mins - 360) * 60_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const stamp = (x: Date) => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const where = [d.chamber_name || d.hospital, d.address, d.area, d.district || d.city].filter(Boolean).join(", ");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BookMyDoc//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${a.id}@bookmydoc.online`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`${d.name}, serial ${a.serial_number}`)}`,
    `LOCATION:${esc(a.visit_type === "online" ? "Video visit" : where)}`,
    `DESCRIPTION:${esc(`Serial ${a.serial_number}. Manage the booking: ${SITE}/b/${token}`)}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Doctor visit", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="visit-${a.date}.ics"`, "Cache-Control": "no-store" } });
}
