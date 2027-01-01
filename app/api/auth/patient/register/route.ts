import { NextRequest, NextResponse } from "next/server";
import { PLACEHOLDER_DOMAIN } from "@/lib/auth/identity";
import { checkCode, codesOn, sendCode } from "@/lib/auth/phoneCode";
import { passwordProblem } from "@/lib/auth/password";
import { createPatient, numberTaken, readPerson, TAKEN } from "@/lib/patient/signup";
import { createServiceClient } from "@/lib/supabase/server";

// POST /api/auth/patient/register
// body: { phone, name, age, gender, password, consent, code?, lang? }
// → { success }, { codeSent: true } (send it again with the code), or
//   { error, field, code? }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const bad = (error: string, field: string | null, status = 400, code?: string) => NextResponse.json({ error, field, code }, { status });

  const read = readPerson(body ?? {});
  if (!read.ok) return bad(read.error, read.field);
  const { person } = read;
  const password = typeof body.password === "string" ? body.password : "";
  const weak = passwordProblem(password);
  if (weak) return bad(weak, "password");

  const db = createServiceClient();
  try {
    if (await numberTaken(db, person.phone)) return bad(TAKEN, "phone", 409, "taken");
  } catch {
    return bad("Couldn't make the account. Try again.", null, 500);
  }

  if (await codesOn(db)) {
    if (!body.code) {
      const sent = await sendCode(db, req, person.phone, "signup", body.lang === "bn" ? "bn" : "en");
      return sent.ok ? NextResponse.json({ codeSent: true }) : bad(sent.error, null, sent.status);
    }
    const right = await checkCode(db, person.phone, "signup", body.code);
    if (!right.ok) return bad(right.error, "code", right.status);
  }

  // The number is the sign-in: a placeholder address stands in for an email.
  const { data: auth, error: authError } = await db.auth.admin.createUser({ email: `${person.phone}${PLACEHOLDER_DOMAIN}`, password, email_confirm: true });
  if (authError || !auth.user) {
    if (/already|exists|registered/i.test(authError?.message ?? "")) return bad(TAKEN, "phone", 409, "taken");
    return bad("Couldn't make the account. Try again.", null, 500);
  }

  const { error } = await createPatient(db, auth.user.id, person);
  if (error) {
    await db.auth.admin.deleteUser(auth.user.id);
    if (error.code === "23505") return bad(TAKEN, "phone", 409, "taken");
    return bad("Couldn't make the account. Try again.", null, 500);
  }
  return NextResponse.json({ success: true }, { status: 201 });
}
