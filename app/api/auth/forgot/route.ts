import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { candidateEmails, isEmail, isPlaceholderEmail, maskEmail, phoneOnlyPatient } from "@/lib/auth/identity";
import { codesOn, sendCode } from "@/lib/auth/phoneCode";
import { phoneText } from "@/lib/i18n";
import { createServiceClient } from "@/lib/supabase/server";

// POST /api/auth/forgot
// body: { identifier: email or phone }
// Emails a 6-digit reset code (the Supabase "Reset password" template must show
// {{ .Token }}; see docs/SETUP.md). The same email also carries a link, which
// works too. A patient account without an email gets its code by SMS, when
// codes are switched on (lib/auth/phoneCode).
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
  if (!identifier) return NextResponse.json({ error: "Enter your email or phone." }, { status: 400 });

  const emails = await candidateEmails(identifier);
  const email = emails.find((e) => !isPlaceholderEmail(e));

  if (!email) {
    // A phone with no real email on the account: nothing to send a code to.
    const db = createServiceClient();
    const account = (await codesOn(db)) ? await phoneOnlyPatient(identifier) : null;
    if (account) {
      const sent = await sendCode(db, req, account.phone, "reset", body.lang === "bn" ? "bn" : "en");
      return sent.ok ? NextResponse.json({ sentTo: phoneText(account.phone), sms: true }) : NextResponse.json({ error: sent.error }, { status: sent.status });
    }
    if (!isEmail(identifier) && emails.length > 0) {
      return NextResponse.json(
        {
          error:
            "This account has no email address yet, so we can't send a code. Ask your doctor's clinic to set a new password for you, then add your email in your profile.",
          code: "no_email",
        },
        { status: 422 },
      );
    }
    return NextResponse.json({ error: "Enter a valid email address or phone number." }, { status: 400 });
  }

  const origin = req.nextUrl.origin;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/forgot-password?step=link")}`,
  });
  if (error) {
    const wait = /rate|seconds|too many/i.test(error.message);
    return NextResponse.json(
      { error: wait ? "Too many codes asked for. Wait a minute, then try again." : "We couldn't send the code. Try again in a minute." },
      { status: wait ? 429 : 502 },
    );
  }

  // Shown only for phone sign-ins, so a person knows which inbox to check.
  return NextResponse.json({ sentTo: isEmail(identifier) ? null : maskEmail(email) });
}
