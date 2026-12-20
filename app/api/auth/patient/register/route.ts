import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

// POST /api/auth/patient/register
// body: { phone, name, age, gender, password }
export async function POST(req: NextRequest) {
  const { phone, name, age, gender, password } = await req.json();

  if (!phone || !name || !password) {
    return NextResponse.json({ error: "Phone, name and password required" }, { status: 400 });
  }

  const supabase = createServiceClient();

  // Create auth user with phone as email proxy
  const email = `${phone.replace(/\D/g, "")}@patient.docapp.local`;
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authError) {
    if (authError.message.includes("already")) {
      return NextResponse.json({ error: "Phone number already registered" }, { status: 409 });
    }
    return NextResponse.json({ error: authError.message }, { status: 500 });
  }

  const cleanPhone = phone.replace(/\D/g, "");

  // A clinic may already have a record for this person: same phone AND same
  // name. A phone can hold several family members, so the phone alone never
  // decides which record is yours.
  const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();
  const { data: unclaimed } = await supabase
    .from("patients").select("id, name").eq("phone", cleanPhone).is("user_id", null).order("created_at").limit(20);
  const existing = ((unclaimed ?? []) as { id: string; name: string | null }[]).find((p) => norm(p.name ?? "") === norm(String(name)));

  if (existing) {
    const { error: linkErr } = await supabase.from("patients").update({
      user_id: authData.user.id,
      name,
      age: age ? parseInt(age) : null,
      gender: gender || null,
      has_portal_access: true,
    }).eq("id", existing.id);
    if (linkErr) {
      await supabase.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json({ error: linkErr.message }, { status: 500 });
    }
    return NextResponse.json({ success: true }, { status: 201 });
  }

  // Insert patient profile
  const { error: patientError } = await supabase.from("patients").insert({
    user_id: authData.user.id,
    phone: cleanPhone,
    name,
    age: age ? parseInt(age) : null,
    gender: gender || null,
    has_portal_access: true,
  });

  if (patientError) {
    await supabase.auth.admin.deleteUser(authData.user.id);
    return NextResponse.json({ error: patientError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true }, { status: 201 });
}
