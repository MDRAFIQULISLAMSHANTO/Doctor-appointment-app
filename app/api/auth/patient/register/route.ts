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

  // One portal account per number, whichever way it was typed (01… / 8801…).
  const digits = String(phone).replace(/\D/g, "");
  const forms = [...new Set([digits, digits.startsWith("880") ? "0" + digits.slice(3) : "", digits.startsWith("0") ? "88" + digits : ""].filter(Boolean))];
  const { data: taken } = await supabase.from("patients").select("id").in("phone", forms).not("user_id", "is", null).limit(1);
  if (taken?.length) return NextResponse.json({ error: "Phone number already registered" }, { status: 409 });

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

  // Always a new profile. A clinic's existing records are added later in the
  // portal with the Patient ID and portal code printed on the prescription:
  // a typed phone number and name prove nothing. (The auth email above already
  // allows only one account per number.)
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
