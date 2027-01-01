import { NextRequest, NextResponse } from "next/server";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { isPlaceholderEmail, PLACEHOLDER_DOMAIN } from "@/lib/auth/identity";
import { checkCode, codesOn, sendCode } from "@/lib/auth/phoneCode";
import { fail, getAccount, signedOut } from "@/lib/patient/portal";
import { numberTaken, TAKEN } from "@/lib/patient/signup";
import { has014 } from "@/lib/schema";
import { queueSms } from "@/lib/sms";
import { bdMobile } from "@/lib/staff";
import { digits, phoneText } from "@/lib/i18n";

// POST /api/auth/phone  body: { phone, password, code? } → { phone } or { codeSent }
// A patient changes the number they sign in with. Bookings, visits and the
// Patient ID stay the same. The password is asked again, and the old number is
// told, so a phone left unlocked can't quietly lose its account. At most one
// change a day, so an account can't be used to text a string of strangers.
export async function POST(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  if (!acc.me || !acc.user.email) return fail("Finish your profile first.", 404);
  const body = await req.json().catch(() => ({}));
  if (!(await has014(acc.svc))) return fail("Changing your number opens after the database update.", 503);
  const phone = bdMobile(body?.phone);
  if (!phone) return fail("Enter a mobile number, like 01712-345678.");
  const old = String(acc.me.phone ?? "");
  if (bdMobile(old) === phone) return fail("That's already your number.");

  // Check the password on a throwaway client, so the session is untouched.
  const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: wrong } = await probe.auth.signInWithPassword({ email: acc.user.email, password: typeof body?.password === "string" ? body.password : "" });
  if (wrong) return fail("Your password isn't right.");
  await probe.auth.signOut();

  const taken = () => NextResponse.json({ error: TAKEN, code: "taken" }, { status: 409 });
  try {
    if (await numberTaken(acc.svc, phone, acc.me.id)) return taken();
  } catch {
    return fail("Couldn't change the number. Try again.", 500);
  }

  const { data: was } = await acc.svc.from("patients").select("sms_language, phone_changed_at").eq("id", acc.me.id).maybeSingle();
  const limit = () => fail("You changed your number today. Try again tomorrow.", 429);
  if (await codesOn(acc.svc)) {
    // No code for a change that can't happen today.
    if (was?.phone_changed_at && Date.now() - new Date(was.phone_changed_at).getTime() < 86_400_000) return limit();
    const purpose = `change:${acc.user.id}`;
    if (!body?.code) {
      const sent = await sendCode(acc.svc, req, phone, purpose, body?.lang === "bn" ? "bn" : "en");
      return sent.ok ? NextResponse.json({ codeSent: true }) : fail(sent.error, sent.status);
    }
    const right = await checkCode(acc.svc, phone, purpose, body.code);
    if (!right.ok) return fail(right.error, right.status);
  }
  // The day's limit is part of the update, so two requests at once can't both pass.
  const { data: changed, error } = await acc.svc.from("patients")
    .update({ phone, phone_changed_at: new Date().toISOString() })
    .eq("id", acc.me.id).eq("user_id", acc.user.id)
    .or(`phone_changed_at.is.null,phone_changed_at.lt.${new Date(Date.now() - 86_400_000).toISOString()}`)
    .select("id").maybeSingle();
  if (error) return error.code === "23505" ? taken() : fail("Couldn't change the number. Try again.", 500);
  if (!changed) return limit();

  // Accounts without an email sign in through an address made from the number.
  if (isPlaceholderEmail(acc.user.email)) {
    const { error: authError } = await acc.svc.auth.admin.updateUserById(acc.user.id, { email: `${phone}${PLACEHOLDER_DOMAIN}`, email_confirm: true });
    if (authError) {
      await acc.svc.from("patients").update({ phone: old, phone_changed_at: was?.phone_changed_at ?? null }).eq("id", acc.me.id).eq("user_id", acc.user.id);
      return /already|exists|registered/i.test(authError.message) ? taken() : fail("Couldn't change the number. Try again.", 500);
    }
  }

  const bn = (was?.sms_language ?? body?.lang) === "bn";
  await queueSms(acc.svc, {
    to: old,
    kind: "number-changed",
    body: bn
      ? `আপনার BookMyDoc নম্বর বদলে ${digits("bn", phoneText(phone))} করা হয়েছে। আপনি না করে থাকলে চেম্বারে জানান।`
      : `Your BookMyDoc number was changed to ${phoneText(phone)}. If this wasn't you, tell the chamber.`,
  });
  return NextResponse.json({ phone });
}
