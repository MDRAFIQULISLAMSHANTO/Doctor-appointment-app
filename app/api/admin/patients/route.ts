import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/server";

// GET /api/admin/patients?phone=01XXXXXXXXX — find one of THIS doctor's patients
// by phone. Patients of other clinics are not returned (they look new), so a
// phone number can't be used to look up who is registered elsewhere.
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: doctor } = await supabase.from("doctors").select("id").eq("user_id", user.id).single();
  if (!doctor) return NextResponse.json({ error: "Doctor not found" }, { status: 404 });

  const phone = req.nextUrl.searchParams.get("phone")?.replace(/\D/g, "");
  if (!phone) return NextResponse.json({ patient: null });

  const svc = createServiceClient();
  // A phone can hold several family members: use the first one linked to this doctor.
  const { data: onNumber } = await svc
    .from("patients").select("id, name, phone, age, gender, has_portal_access").eq("phone", phone).order("created_at").limit(20);
  const ids = ((onNumber ?? []) as { id: string }[]).map((p) => p.id);
  if (!ids.length) return NextResponse.json({ patient: null });

  // select("*") works before and after migration 010 (which adds the clinic's own copy).
  const { data: links } = await svc
    .from("doctor_patients").select("*").eq("doctor_id", doctor.id).in("patient_id", ids).limit(1);
  const link = links?.[0];
  if (!link) return NextResponse.json({ patient: null });
  const patient = ((onNumber ?? []) as { id: string }[]).find((p) => p.id === link.patient_id)!;

  // The clinic's own copy, else the shared profile only where the patient shared
  // it (shares_profile; before migration 010 the column is absent: old links).
  if (link.name) return NextResponse.json({ patient: { ...patient, name: link.name, age: link.age ?? null, gender: link.gender ?? null } });
  if (link.shares_profile === false) return NextResponse.json({ patient: { ...patient, name: "Patient", age: null, gender: null } });
  return NextResponse.json({ patient });
}
