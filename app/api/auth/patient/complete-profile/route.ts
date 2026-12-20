import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/auth/patient/complete-profile
// After Google sign-in: save phone + profile for the signed-in user.
// body: { phone, name, age?, gender? }
export async function POST(req: NextRequest) {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (phone.length < 10 || !name) {
    return NextResponse.json({ error: "Phone and name required" }, { status: 400 });
  }
  const age = body.age ? parseInt(String(body.age)) || null : null;
  const gender = ["male", "female", "other"].includes(body.gender) ? body.gender : null;

  const supabase = createServiceClient();

  const { data: mine } = await supabase.from("patients").select("id").eq("user_id", user.id).maybeSingle();
  if (mine) return NextResponse.json({ success: true });

  // One portal account per phone (any stored format of the number).
  const forms = [...new Set([phone, phone.startsWith("880") ? "0" + phone.slice(3) : "", phone.startsWith("0") ? "88" + phone : ""].filter(Boolean))];
  const { data: taken } = await supabase.from("patients").select("id").in("phone", forms).not("user_id", "is", null).limit(1);
  if (taken?.length) {
    return NextResponse.json({ error: "This phone number already has an account. Sign in with it instead." }, { status: 409 });
  }

  // Always a new profile. A clinic's existing records are added later in the
  // portal with the Patient ID and portal code printed on the prescription:
  // a typed phone number and name prove nothing.
  const { error } = await supabase.from("patients").insert({ user_id: user.id, phone, name, age, gender, has_portal_access: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
