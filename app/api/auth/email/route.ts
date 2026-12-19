import { NextRequest, NextResponse } from "next/server";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isEmail, isPlaceholderEmail } from "@/lib/auth/identity";

// GET  /api/auth/email  → { email | null, pending | null }
// POST /api/auth/email  body: { email, password } → { pending }
// Patients signed up with a phone only; adding an email lets them reset their
// password themselves. Their phone keeps working for sign-in.
// The email only changes after the owner clicks the link Supabase sends to
// the new address, so nobody can claim an inbox they don't control.
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ email: isPlaceholderEmail(user.email) ? null : user.email ?? null, pending: user.new_email ?? null });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: "Sign in again first." }, { status: 401 });
  if (!isEmail(email) || isPlaceholderEmail(email)) return NextResponse.json({ error: "Enter a real email address, like name@gmail.com." }, { status: 400 });
  const admin = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (admin && email === admin) return NextResponse.json({ error: "That email can't be used." }, { status: 400 });
  if (email === user.email.toLowerCase()) return NextResponse.json({ error: "That's already your email." }, { status: 400 });

  // Confirm it's really them before changing where reset codes go.
  const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: wrong } = await probe.auth.signInWithPassword({ email: user.email, password });
  if (wrong) return NextResponse.json({ error: "Your password isn't right." }, { status: 400 });
  await probe.auth.signOut();

  // Supabase emails a confirmation link to the new address; until it's
  // clicked the account keeps its old email.
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${req.nextUrl.origin}/auth/callback?next=${encodeURIComponent("/patient")}` });
  if (error) {
    const taken = /already|exists|registered/i.test(error.message);
    return NextResponse.json({ error: taken ? "That email is already used by another account." : "We couldn't send the confirmation email. Try again." }, { status: taken ? 409 : 500 });
  }
  return NextResponse.json({ pending: email });
}
