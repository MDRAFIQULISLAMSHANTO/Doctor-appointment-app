// GET  /api/doctor/help — BookMyDoc's support contact and the doctor's setup-call requests.
// POST /api/doctor/help { phone, date, window } — "Call me to help set up".
// DELETE /api/doctor/help?id= — take back a request that hasn't happened yet.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { clinicNow, isIsoDate, plusDays } from "@/lib/booking/slots";
import { supportInfo } from "@/lib/plans";

const WINDOWS = {
  morning: { label: "10 AM – 1 PM", hour: 10 },
  afternoon: { label: "3 PM – 6 PM", hour: 15 },
  evening: { label: "7 PM – 9 PM", hour: 19 },
} as const;
type Win = keyof typeof WINDOWS;
const PHONE = /^01[3-9]\d{8}$/;
const MAX_OPEN = 2;

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const full = await has012(ctx.svc);
  const [support, calls] = await Promise.all([
    supportInfo(ctx.svc),
    full
      ? ctx.svc.from("setup_calls").select("id, phone, slot_label, slot_start, status, created_at")
          .eq("doctor_id", ctx.doctor.id).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
  ]);
  return NextResponse.json({ full, support, calls: calls.data ?? [], phone: ctx.doctor.phone ?? "" });
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("Setup calls open after the database update. Call us meanwhile.", 503);
  const body = await req.json().catch(() => null) as { phone?: unknown; date?: unknown; window?: unknown } | null;
  const phone = String(body?.phone ?? "").replace(/\D/g, "").replace(/^880/, "0");
  const win = typeof body?.window === "string" && body.window in WINDOWS ? (body.window as Win) : null;
  const today = clinicNow().date;
  const date = isIsoDate(body?.date) && body.date >= today && body.date <= plusDays(today, 14) ? body.date : null;
  if (!PHONE.test(phone)) return bad("Enter the phone we should call, like 01XXXXXXXXX.");
  if (!date || !win) return bad("Choose a day and a time.");

  const { count } = await ctx.svc.from("setup_calls").select("id", { count: "exact", head: true })
    .eq("doctor_id", ctx.doctor.id).eq("status", "requested");
  if ((count ?? 0) >= MAX_OPEN) return bad("You already asked for a call. We'll ring you at the time you chose.", 409);

  // Dhaka is UTC+6 all year.
  const slot_start = new Date(`${date}T${String(WINDOWS[win].hour).padStart(2, "0")}:00:00+06:00`).toISOString();
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dhaka" }).format(new Date(slot_start));
  const { error } = await ctx.svc.from("setup_calls").insert({
    doctor_id: ctx.doctor.id, phone, slot_start, slot_label: `${day}, ${WINDOWS[win].label}`,
  });
  if (error) return bad("Couldn't send your request. Try again.", 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return bad("Choose a request.");
  const { data, error } = await ctx.svc.from("setup_calls").update({ status: "cancelled" })
    .eq("id", id).eq("doctor_id", ctx.doctor.id).eq("status", "requested").select("id");
  if (error) return bad("Couldn't cancel. Try again.", 500);
  if (!data?.length) return bad("That call already happened or was cancelled.", 409);
  return NextResponse.json({ ok: true });
}
