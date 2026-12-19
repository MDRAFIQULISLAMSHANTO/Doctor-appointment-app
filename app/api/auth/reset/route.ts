import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { candidateEmails, isPlaceholderEmail, landingFor, roleOf } from "@/lib/auth/identity";
import { passwordProblem } from "@/lib/auth/password";

// POST /api/auth/reset
// body: { identifier, code, password }   — code from the reset email
// body: { password }                      — after opening the reset link (already signed in)
// Sets the new password and signs the person in.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  const problem = passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const supabase = await createClient();
  const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
  const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";

  if (code) {
    const email = (await candidateEmails(identifier)).find((e) => !isPlaceholderEmail(e));
    if (!email) return NextResponse.json({ error: "Start again: enter your email or phone." }, { status: 400 });
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "recovery" });
    if (error) {
      const expired = /expired/i.test(error.message);
      return NextResponse.json(
        { error: expired ? "That code has expired. Send a new one." : "That code didn't match. Check the latest email and try again." },
        { status: 400 },
      );
    }
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Your reset session ended. Send a new code." }, { status: 401 });

  const { error: updErr } = await supabase.auth.updateUser({ password });
  if (updErr) {
    const same = /different|same/i.test(updErr.message);
    return NextResponse.json({ error: same ? "Choose a password you haven't used here before." : "We couldn't save the password. Try again." }, { status: 400 });
  }

  const role = await roleOf(user.id, user.email);
  return NextResponse.json({ redirect: role ? landingFor(role, null) : "/login" });
}
