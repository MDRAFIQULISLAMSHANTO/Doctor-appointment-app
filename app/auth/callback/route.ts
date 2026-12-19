import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { landingFor, roleOf, safeNext } from "@/lib/auth/identity";
import { makeResetToken, RESET_COOKIE, RESET_TTL_SECONDS } from "@/lib/auth/resetToken";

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
        // The signed cookie is what lets that step skip the old password.
        if (isReset) {
          const res = NextResponse.redirect(`${origin}/forgot-password?step=link`);
          res.cookies.set(RESET_COOKIE, makeResetToken(user.id), {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/api/auth/reset",
            maxAge: RESET_TTL_SECONDS,
          });
          return res;
        }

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
