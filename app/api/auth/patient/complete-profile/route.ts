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

  // One portal account per phone; family members on it are seen from that account.
  const { data: rows } = await supabase.from("patients").select("id, name, user_id").eq("phone", phone).order("created_at").limit(20);
  const list = (rows ?? []) as { id: string; name: string | null; user_id: string | null }[];
  if (list.some((p) => p.user_id)) {
    return NextResponse.json({ error: "This phone number already has an account. Sign in with it instead." }, { status: 409 });
  }

  // A clinic's record for the same person (same phone and name) becomes yours.
  const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();
  const match = list.find((p) => norm(p.name ?? "") === norm(name));
  const { error } = match
    ? await supabase.from("patients").update({ user_id: user.id, name, age, gender, has_portal_access: true }).eq("id", match.id).is("user_id", null)
    : await supabase.from("patients").insert({ user_id: user.id, phone, name, age, gender, has_portal_access: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
