import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { candidateEmails, landingFor, roleOf, safeNext } from "@/lib/auth/identity";

// POST /api/auth/login
// body: { identifier: email or phone, password, next? }
// One sign-in for doctors, patients and the super admin.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!identifier || !password) {
    return NextResponse.json({ error: "Enter your email or phone and your password." }, { status: 400 });
  }

  const emails = await candidateEmails(identifier);
  if (emails.length === 0) {
    return NextResponse.json({ error: "Enter a valid email address or phone number." }, { status: 400 });
  }

  const supabase = await createClient();
  for (const email of emails) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) continue;

    const role = await roleOf(data.user.id, data.user.email);
    if (!role) {
      // A login without a profile (e.g. Google sign-up not finished).
      return NextResponse.json({ redirect: "/patient/complete-profile?next=/patient" });
    }
    return NextResponse.json({ role, redirect: landingFor(role, safeNext(body.next)) });
  }

  return NextResponse.json(
    { error: "That email or phone and password don't match. Check them, or reset your password." },
    { status: 401 },
  );
}
