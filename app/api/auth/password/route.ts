import { NextRequest, NextResponse } from "next/server";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { passwordProblem } from "@/lib/auth/password";

// POST /api/auth/password
// body: { current, password }
// A signed-in doctor or patient changes their password.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const current = typeof body.current === "string" ? body.current : "";
  const password = typeof body.password === "string" ? body.password : "";

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: "Sign in again, then change your password." }, { status: 401 });

  const problem = passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  if (password === current) return NextResponse.json({ error: "The new password must be different." }, { status: 400 });

  // Check the current password on a throwaway client, so the session is untouched.
  const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: wrong } = await probe.auth.signInWithPassword({ email: user.email, password: current });
  if (wrong) return NextResponse.json({ error: "Your current password isn't right." }, { status: 400 });
  await probe.auth.signOut();

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return NextResponse.json({ error: "We couldn't save the password. Try again." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
