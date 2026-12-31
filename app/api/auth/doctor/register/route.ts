import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isEmail, isPlaceholderEmail, roleOf } from "@/lib/auth/identity";
import { passwordProblem } from "@/lib/auth/password";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";
import { isReservedSlug } from "@/lib/slugs";

// POST /api/auth/doctor/register
// body: { email, password, name, specialty, phone, hospital, address, city, bio, photo_url, logo_url, theme_color, code? }
//
// With DOCTOR_EMAIL_CODES=on (needs working email sending, see docs/SETUP.md):
//   without `code` → emails a 6-digit code, answers { codeSent: true }
//   with `code`    → checks it, makes the practice and signs the doctor in
// Without the setting the account is made straight away, email unproven.
export async function POST(req: NextRequest) {
  const { email, password, name, specialty, phone, hospital, address, city, bio, photo_url, logo_url, theme_color, code } = await req.json().catch(() => ({}));

  if (!email || !password || !name || !specialty) {
    return NextResponse.json({ error: "Email, password, name and specialty required" }, { status: 400 });
  }
  if (typeof email !== "string" || !isEmail(email) || isPlaceholderEmail(email)) {
    return NextResponse.json({ error: "Enter a real email address, like name@gmail.com." }, { status: 400 });
  }

  const admin = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (admin && email.trim().toLowerCase() === admin) return NextResponse.json({ error: "That email can't be used." }, { status: 400 });
  const weak = passwordProblem(String(password));
  if (weak) return NextResponse.json({ error: weak, field: "password" }, { status: 400 });
  if (typeof name !== "string" || typeof specialty !== "string") return NextResponse.json({ error: "Enter your name and specialty." }, { status: 400 });

  const supabase = createServiceClient();

  const byCode = process.env.DOCTOR_EMAIL_CODES === "on";
  const digits = typeof code === "string" ? code.replace(/\D/g, "") : "";
  if (byCode && !digits) return sendCode(email.trim());

  const made = byCode ? await confirmCode(email.trim(), digits, password) : await makeNow(email, password);
  if ("problem" in made) return made.problem;

  const cleanName = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-") || "doctor";
  // Words used by the app's own pages get a "dr-" in front.
  const baseSlug = isReservedSlug(cleanName) ? `dr-${cleanName}` : cleanName;

  let slug = baseSlug;
  let attempt = 1;
  while (true) {
    const { data: existing } = await supabase
      .from("doctors").select("id").eq("slug", slug).maybeSingle();
    if (!existing) break;
    attempt++;
    slug = `${baseSlug}-${attempt}`;
  }

  const { error: doctorError } = await supabase.from("doctors").insert({
    user_id: made.userId,
    slug,
    name,
    specialty,
    email,
    phone: phone || null,
    hospital: hospital || null,
    address: address || null,
    city: city || null,
    bio: bio || null,
    photo_url: photo_url || null,
    logo_url: logo_url || null,
    theme_color: theme_color || "#1E6FD9",
    // Anyone can sign up, so nothing is public until the doctor publishes it.
    ...((await has012(supabase)) ? { published: false } : {}),
  });

  if (doctorError) {
    await undo(made.userId, byCode);
    return NextResponse.json({ error: "Couldn't make the account. Try again.", code: "restart" }, { status: 500 });
  }

  return NextResponse.json({ success: true, slug, signedIn: byCode }, { status: 201 });
}

type SignUpUser = { id?: string; identities?: unknown[] | null };
type SignUpAnswer = SignUpUser & { user?: SignUpUser; access_token?: string; code?: string | number; error_code?: string };
type Made = { userId: string } | { problem: NextResponse };

const taken = () => NextResponse.json({ error: "This email already has an account.", field: "email", code: "taken" }, { status: 409 });

/** The account as it was before codes: usable at once, email taken on trust. */
async function makeNow(email: string, password: string): Promise<Made> {
  const { data, error } = await createServiceClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (!error) return { userId: data.user.id };
  if (error.message.includes("already")) return { problem: taken() };
  return { problem: NextResponse.json({ error: "Couldn't make the account. Try again." }, { status: 500 }) };
}

/**
 * Emails the code. The login is made with a throwaway password: Supabase keeps
 * the first password given for an unproven email, so storing the real one here
 * would let whoever typed the address first keep a way in. Asking again for an
 * unproven email just sends a new code.
 */
async function sendCode(email: string) {
  // Asked directly, not with supabase-js: its signUp() (2.106.1) drops the user
  // from this answer, and that user is what tells a new email from a taken one.
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({ email, password: `${randomBytes(32).toString("base64url")}aA1!` }),
  }).catch(() => null);
  const body = (await res?.json().catch(() => null)) as SignUpAnswer | null;
  const reason = body?.error_code ?? body?.code;
  if (reason === "user_already_exists" || reason === "email_exists") return taken();
  if (res?.status === 429) {
    return NextResponse.json({ error: "Too many codes asked for. Wait a minute, then try again." }, { status: 429 });
  }
  const user = body?.user ?? body;
  // A session means Supabase isn't asking for confirmation, so no code went out.
  const unasked = !!body?.access_token;
  if (!res?.ok || !user?.id || unasked) {
    if (unasked && user?.id) await createServiceClient().auth.admin.deleteUser(user.id);
    console.error("doctor sign-up code not sent:", unasked ? "'Confirm email' is off in Supabase" : reason ?? res?.status ?? "no answer");
    return NextResponse.json({ error: "We couldn't send the code. Try again in a minute." }, { status: 502 });
  }
  // For an email with a proven account Supabase answers with a user that has no identities.
  if (!user.identities?.length) return taken();
  return NextResponse.json({ codeSent: true });
}

/** Checks the code, signs the doctor in on this browser, then sets the password they chose. */
async function confirmCode(email: string, token: string, password: string): Promise<Made> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "signup" });
  if (error || !data.user) {
    return { problem: NextResponse.json({ error: "That code is wrong or has expired. Check the latest email, or send a new code.", field: "code" }, { status: 400 }) };
  }
  // Only a login that was unproven until now gets here; never touch one already in use.
  if (await roleOf(data.user.id, data.user.email)) {
    await supabase.auth.signOut();
    return { problem: taken() };
  }
  const { error: weak } = await supabase.auth.updateUser({ password });
  if (weak) {
    await undo(data.user.id, true);
    return { problem: NextResponse.json({ error: "Choose a different password, then send a new code.", field: "password", code: "restart" }, { status: 400 }) };
  }
  return { userId: data.user.id };
}

/** Removes a login made moments ago, so the doctor can start again with the same email. */
async function undo(userId: string, signedIn: boolean) {
  if (signedIn) await (await createClient()).auth.signOut();
  await createServiceClient().auth.admin.deleteUser(userId);
}
