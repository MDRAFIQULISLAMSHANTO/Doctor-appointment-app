import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { candidateEmails, isPlaceholderEmail, landingFor, phoneOnlyPatient, roleOf } from "@/lib/auth/identity";
import { checkCode, codesOn } from "@/lib/auth/phoneCode";
import { createServiceClient } from "@/lib/supabase/server";
import { passwordProblem } from "@/lib/auth/password";
import { checkResetToken, RESET_COOKIE } from "@/lib/auth/resetToken";

// POST /api/auth/reset
// body: { identifier, code, password }   — code from the reset email or SMS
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
    if (!email) {
      const db = createServiceClient();
      const account = (await codesOn(db)) ? await phoneOnlyPatient(identifier) : null;
      if (account) {
        const right = await checkCode(db, account.phone, "reset", code);
        if (!right.ok) return NextResponse.json({ error: right.error }, { status: right.status });
        const { error: notSaved } = await db.auth.admin.updateUserById(account.userId, { password });
        if (notSaved) return NextResponse.json({ error: "We couldn't save the password. Try again." }, { status: 400 });
        const { error: notIn } = await supabase.auth.signInWithPassword({ email: account.email, password });
        // Whoever else was signed in with the old password isn't any more.
        if (!notIn) await supabase.auth.signOut({ scope: "others" });
        return NextResponse.json({ redirect: notIn ? "/login" : landingFor("patient", null) });
      }
    }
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
  // Without a code, only a browser that just opened the reset link may set a
  // password this way. Anyone else changes it in Settings with the current one.
  if (!code && !checkResetToken(req.cookies.get(RESET_COOKIE)?.value, user.id)) {
    return NextResponse.json({ error: "This reset link has expired. Send a new code." }, { status: 401 });
  }

  const { error: updErr } = await supabase.auth.updateUser({ password });
  if (updErr) {
    const same = /different|same/i.test(updErr.message);
    return NextResponse.json({ error: same ? "Choose a password you haven't used here before." : "We couldn't save the password. Try again." }, { status: 400 });
  }

  const role = await roleOf(user.id, user.email);
  const res = NextResponse.json({ redirect: role ? landingFor(role, null) : "/login" });
  res.cookies.set(RESET_COOKIE, "", { path: "/api/auth/reset", maxAge: 0 });
  return res;
}
