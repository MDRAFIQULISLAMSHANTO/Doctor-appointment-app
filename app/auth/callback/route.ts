import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { landingFor, roleOf, safeNext } from "@/lib/auth/identity";

// Return address for Google sign-in and for links in auth emails (password reset).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  // Password-reset links come back here with exactly this address.
  const isReset = searchParams.get("next") === "/forgot-password?step=link";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // Password-reset link: go straight to "choose a new password".
        if (isReset) return NextResponse.redirect(`${origin}/forgot-password?step=link`);

        const role = await roleOf(user.id, user.email);
        // A Google sign-up without a patient profile yet.
        if (!role) return NextResponse.redirect(`${origin}/patient/complete-profile?next=${encodeURIComponent(next ?? "/patient")}`);
        return NextResponse.redirect(`${origin}${landingFor(role, next)}`);
      }
    }
  }
  const failed = isReset ? "/forgot-password?error=link" : "/login?error=google";
  return NextResponse.redirect(`${origin}${failed}`);
}
