import { NextRequest, NextResponse } from "next/server";
import { roleOf } from "@/lib/auth/identity";
import { checkCode, codesOn, sendCode } from "@/lib/auth/phoneCode";
import { createPatient, numberTaken, readPerson, TAKEN } from "@/lib/patient/signup";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/auth/patient/complete-profile
// After Google sign-in: save the number and details of the signed-in person.
// body: { phone, name, age, gender, consent, code?, lang? } → { success } or { codeSent }
export async function POST(req: NextRequest) {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const role = await roleOf(user.id, user.email);
  if (role === "patient") return NextResponse.json({ success: true });
  if (role) return NextResponse.json({ error: "This sign-in belongs to a doctor or an assistant." }, { status: 409 });

  const body = await req.json().catch(() => ({}));
  const read = readPerson(body ?? {});
  if (!read.ok) return NextResponse.json({ error: read.error, field: read.field }, { status: 400 });

  const db = createServiceClient();
  const failed = () => NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  try {
    if (await numberTaken(db, read.person.phone)) return NextResponse.json({ error: TAKEN, field: "phone", code: "taken" }, { status: 409 });
  } catch {
    return failed();
  }
  if (await codesOn(db)) {
    const purpose = `profile:${user.id}`;
    if (!body.code) {
      const sent = await sendCode(db, req, read.person.phone, purpose, body.lang === "bn" ? "bn" : "en");
      return sent.ok ? NextResponse.json({ codeSent: true }) : NextResponse.json({ error: sent.error, field: null }, { status: sent.status });
    }
    const right = await checkCode(db, read.person.phone, purpose, body.code);
    if (!right.ok) return NextResponse.json({ error: right.error, field: "code" }, { status: right.status });
  }
  const { error } = await createPatient(db, user.id, read.person);
  if (error?.code === "23505") return NextResponse.json({ error: TAKEN, field: "phone", code: "taken" }, { status: 409 });
  return error ? failed() : NextResponse.json({ success: true });
}
