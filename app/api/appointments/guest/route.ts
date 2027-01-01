// POST /api/appointments/guest → book without an account (Patient journey 4.8).
// body: { doctor_id, date, time_slot, service_id, visit_type, problem_text,
//         keep_health, guest_name, guest_phone, guest_age, guest_gender, lang }
// With BOOKING_CODES=on a new number is proven with a code first: answers
// { codeSent: true }, then send the same body with `code`. Either way the
// booking's own link (manage_token) is the way back to it, sent by SMS.
import { NextRequest, NextResponse } from "next/server";
import { checkCode, codesOn, isProven, PROVEN_COOKIE, PROVEN_SECONDS, proven, sendCode } from "@/lib/auth/phoneCode";
import { bookSlot } from "@/lib/booking/server";
import { notifyBooked } from "@/lib/sms";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const bn = body.lang === "bn";
  const name = typeof body.guest_name === "string" ? body.guest_name.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  const phone = String(body.guest_phone ?? "").replace(/\D/g, "").replace(/^880(?=1)/, "0");
  if (!name) return NextResponse.json({ error: bn ? "রোগীর নাম লিখুন।" : "Enter the patient's name.", field: "name" }, { status: 400 });
  if (!/^01[3-9]\d{8}$/.test(phone)) return NextResponse.json({ error: bn ? "১১ অঙ্কের মোবাইল নম্বর লিখুন, যেমন 01712345678।" : "Enter an 11-digit mobile number, like 01712345678.", field: "phone" }, { status: 400 });
  const age = Number.parseInt(String(body.guest_age ?? ""), 10);

  const db = createServiceClient();
  const ask = (await codesOn(db, true)) && !isProven(req.cookies.get(PROVEN_COOKIE)?.value, phone);
  if (ask) {
    if (!body.code) {
      const sent = await sendCode(db, req, phone, "booking", bn ? "bn" : "en");
      return sent.ok ? NextResponse.json({ codeSent: true }) : NextResponse.json({ error: sent.error, code: "code" }, { status: sent.status === 500 ? 502 : sent.status });
    }
    const right = await checkCode(db, phone, "booking", body.code);
    if (!right.ok) return NextResponse.json({ error: right.error, code: "code" }, { status: right.status });
  }
  // The number is proven even if the time has just gone: no second code.
  const remember = (res: NextResponse) => {
    if (ask) res.cookies.set(PROVEN_COOKIE, proven(phone), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/appointments", maxAge: PROVEN_SECONDS });
    return res;
  };
  const r = await bookSlot(db, body, {
    patient_id: null,
    is_guest: true,
    guest_name: name,
    guest_phone: phone,
    guest_age: age >= 0 && age <= 130 ? age : null,
    guest_gender: ["male", "female", "other"].includes(body.guest_gender) ? body.guest_gender : null,
  }, { phone, name });
  if (!r.ok) return remember(NextResponse.json({ error: r.error, code: r.code }, { status: r.status }));
  await notifyBooked(db, r.appointment.id, bn ? "bn" : "en");
  return remember(NextResponse.json({ appointment: r.appointment }, { status: 201 }));
}
