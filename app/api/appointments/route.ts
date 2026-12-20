import { NextRequest, NextResponse } from "next/server";
import { bookSlot } from "@/lib/booking/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// GET /api/appointments — fetch patient's appointments
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: patient } = await supabase
    .from("patients").select("id").eq("user_id", user.id).single();
  if (!patient) return NextResponse.json({ appointments: [] });

  const { data } = await supabase
    .from("appointments")
    .select("*, doctors(name, specialty), prescriptions(id, diagnosis, file_url)")
    .eq("patient_id", patient.id)
    .order("date", { ascending: false });

  return NextResponse.json({ appointments: data ?? [] });
}

// POST /api/appointments — book appointment + assign serial number
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const { data: patient } = await supabase
    .from("patients").select("id").eq("user_id", user.id).maybeSingle();
  if (!patient) return NextResponse.json({ error: "Finish your profile first, then book." }, { status: 404 });

  const svc = createServiceClient();
  const r = await bookSlot(svc, body, { patient_id: patient.id });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  const doctor_id = body.doctor_id;

  // Link patient to doctor. The patient booked this doctor themselves, so the
  // clinic may see the profile they wrote (shares_profile, migration 010).
  // Written with the server key: patients have no write access to these links.
  const link = await svc.from("doctor_patients")
    .upsert({ doctor_id, patient_id: patient.id, shares_profile: true }, { onConflict: "doctor_id,patient_id" });
  if (link.error) {
    // Before migration 010 the column doesn't exist yet.
    await svc.from("doctor_patients")
      .upsert({ doctor_id, patient_id: patient.id }, { onConflict: "doctor_id,patient_id", ignoreDuplicates: true });
  }

  return NextResponse.json({ appointment: r.appointment }, { status: 201 });
}
