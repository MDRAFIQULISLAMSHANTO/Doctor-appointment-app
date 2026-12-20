// POST   { patient_code, portal_code } → add a clinic record (a family member,
//        or the person's own record from before they had an account).
// DELETE ?id=…                          → remove an added record from this account.
//
// The portal code is printed only on prescriptions from the clinic that
// created the record, so holding the paper is the proof. A typed phone number
// never grants access.
import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { fail, getAccount, signedOut } from "@/lib/patient/portal";

const clean = (v: unknown) => (typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : "");
const newCode = () => randomBytes(4).toString("hex").toUpperCase();

export async function POST(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  if (!acc.canAdd) return fail("Adding records isn't switched on yet. Try again later.", 409);
  const body = await req.json().catch(() => ({}));
  const patientCode = clean(body.patient_code);
  const portalCode = clean(body.portal_code);
  if (!/^P\d{4,}$/.test(patientCode) || portalCode.length < 6) return fail("Enter the Patient ID and portal code exactly as printed.");

  const nope = () => fail("That Patient ID and portal code don't match. Check the prescription and try again.");
  const { data: p } = await acc.svc.from("patients").select("id, user_id, managed_by, claim_code").eq("patient_code", patientCode).maybeSingle();
  if (!p || !p.claim_code || clean(p.claim_code) !== portalCode) return nope();
  if (p.user_id === acc.user.id || p.managed_by === acc.user.id) return fail("That record is already in your account.");
  if (p.user_id) return fail("That person has their own account. They can sign in with their phone number.");
  if (p.managed_by) return fail("That record is already added to another account. Ask the clinic for help.");

  // Only succeeds if nobody added it in the meantime.
  const { data: done } = await acc.svc
    .from("patients")
    .update({ managed_by: acc.user.id })
    .eq("id", p.id)
    .is("managed_by", null)
    .is("user_id", null)
    .select("id")
    .maybeSingle();
  if (!done) return fail("That record is already added to another account. Ask the clinic for help.");
  return NextResponse.json({ ok: true, id: done.id });
}

export async function DELETE(req: NextRequest) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!acc.people.some((p) => p.id === id && !p.self)) return fail("That record wasn't found.", 404);
  // A fresh code, so the old printed one can't add it again.
  const { error } = await acc.svc.from("patients").update({ managed_by: null, claim_code: newCode() }).eq("id", id).eq("managed_by", acc.user.id);
  if (error) return fail("Couldn't remove it. Try again.", 500);
  return NextResponse.json({ ok: true });
}
