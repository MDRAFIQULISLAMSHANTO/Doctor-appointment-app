// PATCH /api/patient/profile
// body: { name?, age?, gender? }                       their details
//       { health: { allergies, conditions, no_conditions } }
//       { sms_language: "en" | "bn" }
// Changes the account holder's own record only. The phone number is the
// sign-in and changes through /api/auth/phone; clinics keep their own copies.
import { NextRequest, NextResponse } from "next/server";
import { fail, getAccount, signedOut } from "@/lib/patient/portal";
import { has014 } from "@/lib/schema";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[ \t]+/g, " ").trim().slice(0, max) || null : null);

export async function PATCH(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  if (!acc.me) return fail("Finish your profile first.", 404);
  const body = await req.json().catch(() => ({}));

  if (body?.health && typeof body.health === "object") {
    if (!(await has014(acc.svc))) return fail("This opens after the next update.", 503);
    const none = body.health.no_conditions === true;
    const { error } = await acc.svc.from("patient_health").upsert({
      patient_id: acc.me.id,
      allergies: text(body.health.allergies, 500),
      conditions: none ? null : text(body.health.conditions, 500),
      no_conditions: none,
      updated_at: new Date().toISOString(),
    });
    return error ? fail("Couldn't save. Try again.", 500) : NextResponse.json({ ok: true });
  }

  const next: Record<string, string | number | null> = {};
  if (body?.sms_language === "en" || body?.sms_language === "bn") {
    if (!(await has014(acc.svc))) return fail("This opens after the next update.", 503);
    next.sms_language = body.sms_language;
  }
  if (typeof body?.name === "string") {
    const name = body.name.replace(/\s+/g, " ").trim().slice(0, 120);
    if (name.length < 2) return fail("Enter your full name.");
    next.name = name;
  }
  if (body?.age === null || body?.age === "") next.age = null;
  else if (body?.age !== undefined) {
    const age = Number(body.age);
    if (!Number.isFinite(age) || age < 0 || age > 130) return fail("Enter your age in years.");
    next.age = Math.round(age);
  }
  if (body?.gender !== undefined) {
    if (body.gender !== null && body.gender !== "" && !["male", "female", "other"].includes(body.gender)) return fail("Choose female, male or other.");
    next.gender = body.gender || null;
  }
  if (!Object.keys(next).length) return fail("Nothing to save.");
  const { error } = await acc.svc.from("patients").update(next).eq("id", acc.me.id).eq("user_id", acc.user.id);
  if (error) return fail("Couldn't save. Try again.", 500);
  return NextResponse.json({ ok: true });
}
