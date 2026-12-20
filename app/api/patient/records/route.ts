// POST   { patient_code, portal_code } → add a clinic record (a family member,
//        or the person's own record from before they had an account).
// DELETE ?id=…                          → remove an added record from this account.
//
// The portal code is printed only on prescriptions from the clinic that
// created the record, so holding the paper is the proof. A typed phone number
// never grants access. Each code works once, and tries are limited per account
// and per Patient ID, so codes can't be guessed.
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { fail, getAccount, newPortalCode, signedOut, type Account } from "@/lib/patient/portal";

const HOUR = 3_600_000;
const TRIES_PER_ACCOUNT = 5; // an hour
const TRIES_PER_PATIENT = 10; // a day, from any account

const clean = (v: unknown) => (typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : "");
const digest = (v: string) => createHash("sha256").update(v).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Records this try before counting, so parallel requests can't slip past the limit. */
async function startTry(acc: Account, patientCode: string): Promise<{ id: number } | "limit" | "unavailable"> {
  const table = () => acc.svc.from("portal_claim_attempts");
  const { data: row, error } = await table().insert({ user_id: acc.user.id, patient_code: patientCode }).select("id").single();
  if (error || !row) return "unavailable";
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [mine, theirs] = await Promise.all([
    table().select("id", { count: "exact", head: true }).eq("user_id", acc.user.id).gte("created_at", since(HOUR)),
    table().select("id", { count: "exact", head: true }).eq("patient_code", patientCode).gte("created_at", since(24 * HOUR)),
    table().delete().lt("created_at", since(25 * HOUR)),
  ]);
  if (mine.error || theirs.error || mine.count === null || theirs.count === null) return "unavailable";
  return mine.count > TRIES_PER_ACCOUNT || theirs.count > TRIES_PER_PATIENT ? "limit" : { id: row.id as number };
}

export async function POST(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  if (!acc.canAdd) return fail("Adding records isn't switched on yet. Try again later.", 409);
  const body = await req.json().catch(() => ({}));
  const patientCode = clean(body.patient_code);
  const portalCode = clean(body.portal_code);
  if (!/^P\d{4,}$/.test(patientCode) || portalCode.length < 8 || portalCode.length > 20) return fail("Enter the Patient ID and portal code exactly as printed.");

  const attempt = await startTry(acc, patientCode);
  if (attempt === "unavailable") return fail("Adding records isn't available right now. Try again later.", 503);
  if (attempt === "limit") return fail("Too many tries. Wait a while, then check the code on the prescription and try again.", 429);

  const nope = () => fail("That Patient ID and portal code don't match. Check the prescription and try again.");
  const { data: p } = await acc.svc.from("patients").select("id, user_id, managed_by, claim_code").eq("patient_code", patientCode).maybeSingle();
  if (!p || !p.claim_code || !same(clean(p.claim_code), portalCode)) return nope();
  if (p.user_id === acc.user.id || p.managed_by === acc.user.id) return fail("That record is already in your account.");
  if (p.user_id) return fail("That person has their own account. They can sign in with their phone number.");
  if (p.managed_by) return fail("That record is already in another account. The person who added it can remove it under Family.");

  // Only succeeds if nobody added it in the meantime. The code changes, so the
  // printed one can't be used a second time.
  const { data: done } = await acc.svc
    .from("patients")
    .update({ managed_by: acc.user.id, claim_code: newPortalCode() })
    .eq("id", p.id)
    .eq("claim_code", p.claim_code)
    .is("managed_by", null)
    .is("user_id", null)
    .select("id")
    .maybeSingle();
  if (!done) return fail("That record is already in another account. The person who added it can remove it under Family.");
  // A correct code doesn't count as a try, so a large family can be added at once.
  await acc.svc.from("portal_claim_attempts").delete().eq("id", attempt.id);
  return NextResponse.json({ ok: true, id: done.id });
}

export async function DELETE(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!acc.people.some((p) => p.id === id && !p.self)) return fail("That record wasn't found.", 404);
  // A fresh code, so the old printed one can't add it again.
  const { error } = await acc.svc.from("patients").update({ managed_by: null, claim_code: newPortalCode() }).eq("id", id).eq("managed_by", acc.user.id);
  if (error) return fail("Couldn't remove it. Try again.", 500);
  return NextResponse.json({ ok: true });
}
