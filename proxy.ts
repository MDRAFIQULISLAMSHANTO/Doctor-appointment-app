import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname, origin } = request.nextUrl;
  const hostname = request.headers.get("host") || "";

  // ── SUBDOMAIN ROUTING ────────────────────────────────────────────────────────
  // Only rewrite if ROOT_DOMAIN is set and hostname is truly a subdomain of it
  const rootDomain = process.env.ROOT_DOMAIN;
  if (rootDomain && hostname.endsWith(`.${rootDomain}`)) {
    const subdomain = hostname.slice(0, hostname.length - rootDomain.length - 1);
    const RESERVED = ["www", "", "super-admin", "api"];
    if (subdomain && !RESERVED.includes(subdomain)) {
      const url = request.nextUrl.clone();
      url.pathname = `/${subdomain}${pathname}`;
      return NextResponse.rewrite(url);
    }
  }

  // ── SUPABASE AUTH ────────────────────────────────────────────────────────────
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Skip auth enforcement if Supabase env vars not configured
  if (!supabaseUrl || !supabaseKey) return supabaseResponse;

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  const toLogin = (next: string) => NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, origin));
  const here = pathname + request.nextUrl.search;

  // Super admin — /super-admin/*
  if (pathname.startsWith("/super-admin") && pathname !== "/super-admin/login") {
    if (!user) return toLogin(here);
    if (!user.email || user.email !== process.env.SUPER_ADMIN_EMAIL) return NextResponse.redirect(new URL("/", origin));
  }

  // Doctor workspace — /doctor/* and the older /admin screens (sign-up stays open)
  const doctorArea = pathname === "/doctor" || pathname.startsWith("/doctor/") ||
    pathname.startsWith("/admin/dashboard") || pathname.startsWith("/admin/checkin") || pathname.startsWith("/admin/new-appointment");
  if (doctorArea && !user) return toLogin(here);

  // Front desk — /desk (the assistant's screen)
  if ((pathname === "/desk" || pathname.startsWith("/desk/")) && !user) return toLogin(here);

  // Patient area — /patient and /patient/dashboard
  if ((pathname === "/patient" || pathname.startsWith("/patient/dashboard")) && !user) return toLogin(here);

  // Old doctor-scoped patient dashboards — /[slug]/patient/dashboard
  if (/^\/(d\/)?[^/]+\/patient\/dashboard/.test(pathname) && !user) return toLogin("/patient");

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
