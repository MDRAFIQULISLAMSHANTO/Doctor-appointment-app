// POST /api/appointments/guest → book without an account.
// body: { doctor_id, date, time_slot, service, visit_type, problem_text, notes,
//         guest_name, guest_phone, guest_age, guest_gender }
import { NextRequest, NextResponse } from "next/server";
import { bookSlot } from "@/lib/booking/server";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = typeof body.guest_name === "string" ? body.guest_name.trim().slice(0, 120) : "";
  const phone = String(body.guest_phone ?? "").replace(/\D/g, "");
  if (!name) return NextResponse.json({ error: "Enter the patient's name." }, { status: 400 });
  if (phone.length < 10 || phone.length > 15) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  const age = Number.parseInt(String(body.guest_age ?? ""), 10);

  const r = await bookSlot(createServiceClient(), body, {
    patient_id: null,
    is_guest: true,
    guest_name: name,
    guest_phone: phone,
    guest_age: age >= 0 && age <= 130 ? age : null,
    guest_gender: ["male", "female", "other"].includes(body.guest_gender) ? body.guest_gender : null,
  });
  return r.ok ? NextResponse.json({ appointment: r.appointment }, { status: 201 }) : NextResponse.json({ error: r.error }, { status: r.status });
}
