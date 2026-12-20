// PATCH /api/patient/profile  body: { name?, age?, gender? }
// Changes the account holder's own record only. The phone number is the
// sign-in and isn't changed here; clinics keep their own copies of details.
import { NextRequest, NextResponse } from "next/server";
import { fail, getAccount, signedOut } from "@/lib/patient/portal";

export async function PATCH(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  if (!acc.me) return fail("Finish your profile first.", 404);
  const body = await req.json().catch(() => ({}));
  const next: { name?: string; age?: number | null; gender?: string | null } = {};
  if (typeof body.name === "string") {
    const name = body.name.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!name) return fail("Enter your name.");
    next.name = name;
  }
  if (body.age === null || body.age === "") next.age = null;
  else if (body.age !== undefined) {
    const age = Number(body.age);
    if (!Number.isFinite(age) || age < 0 || age > 130) return fail("Enter a real age.");
    next.age = Math.round(age);
  }
  if (body.gender !== undefined) {
    if (body.gender !== null && body.gender !== "" && !["male", "female", "other"].includes(body.gender)) return fail("Pick male, female or other.");
    next.gender = body.gender || null;
  }
  if (!Object.keys(next).length) return fail("Nothing to save.");
  const { error } = await acc.svc.from("patients").update(next).eq("id", acc.me.id).eq("user_id", acc.user.id);
  if (error) return fail("Couldn't save. Try again.", 500);
  return NextResponse.json({ ok: true });
}
