import { NextRequest, NextResponse } from "next/server";
import { bookSlot } from "@/lib/booking/server";
import { getAccount } from "@/lib/patient/portal";
import { has014 } from "@/lib/schema";
import { notifyBooked } from "@/lib/sms";

// GET /api/appointments — the signed-in patient's appointments
export async function GET() {
  const acc = await getAccount();
  if (!acc) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!acc.me) return NextResponse.json({ appointments: [] });
  const { data } = await acc.svc
    .from("appointments")
    .select("*, doctors(name, specialty), prescriptions(id, diagnosis, file_url)")
    .eq("patient_id", acc.me.id)
    .order("date", { ascending: false });
  return NextResponse.json({ appointments: data ?? [] });
}

// POST /api/appointments — book for me or someone in my family (4.9, 4.10).
// body: as the guest route, plus { patient_id? } for a family member.
export async function POST(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const bn = body.lang === "bn";
  const person = typeof body.patient_id === "string" && body.patient_id ? acc.people.find((p) => p.id === body.patient_id) : acc.people.find((p) => p.self);
  if (!person) return NextResponse.json({ error: bn ? "আগে প্রোফাইল শেষ করুন, তারপর বুক করুন।" : "Finish your profile first, then book." }, { status: 404 });

  const r = await bookSlot(acc.svc, body, { patient_id: person.id }, { phone: person.phone.replace(/\D/g, ""), patientId: person.id, name: person.name });
  if (!r.ok) return NextResponse.json({ error: r.error, code: r.code }, { status: r.status });

  // Link patient to doctor. The patient booked this doctor themselves, so the
  // clinic may see the profile they wrote (shares_profile, migration 010).
  const doctor_id = body.doctor_id;
  const link = await acc.svc.from("doctor_patients").upsert({ doctor_id, patient_id: person.id, shares_profile: true }, { onConflict: "doctor_id,patient_id" });
  if (link.error) await acc.svc.from("doctor_patients").upsert({ doctor_id, patient_id: person.id }, { onConflict: "doctor_id,patient_id", ignoreDuplicates: true });
  // Booking while signed in is also what lets this doctor read the health
  // details the patient wrote. Nothing else turns this on.
  if (await has014(acc.svc)) await acc.svc.from("doctor_patients").update({ shares_health: true }).eq("doctor_id", doctor_id).eq("patient_id", person.id);

  await notifyBooked(acc.svc, r.appointment.id, bn ? "bn" : "en");
  return NextResponse.json({ appointment: r.appointment }, { status: 201 });
}
