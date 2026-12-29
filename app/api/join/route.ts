// POST /api/join { token, password? }
// Opens a doctor's desk for the person holding an assistant invite link.
// Signed in already: that account joins. Not signed in: a password is set for
// an account on the invited phone, then they're signed in.
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";
import { hashToken, staffEmail } from "@/lib/staff";

const gone = () => NextResponse.json({ error: "This link has expired or was already used. Ask the doctor to send a new one." }, { status: 404 });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { token?: unknown; password?: unknown } | null;
  const token = typeof body?.token === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(body.token) ? body.token : null;
  if (!token) return gone();
  const svc = createServiceClient();
  if (!(await has012(svc))) return gone();

  const token_hash = hashToken(token);
  const { data: invite } = await svc.from("clinic_staff").select("id, doctor_id, user_id, name, phone, status, token_expires")
    .eq("token_hash", token_hash).in("status", ["invited", "active"]).maybeSingle();
  if (!invite || !invite.token_expires || new Date(invite.token_expires) <= new Date()) return gone();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let userId: string;

  if (user) {
    userId = user.id;
  } else {
    const password = typeof body?.password === "string" ? body.password : "";
    if (password.length < 8) return NextResponse.json({ error: "Use at least 8 characters for your password." }, { status: 400 });
    const email = staffEmail(invite.phone);

    // An assistant account on this phone from before (a new link after a
    // forgotten password): only reset it if it isn't running another desk.
    const { data: rows } = await svc.from("clinic_staff").select("id, user_id, status").eq("phone", invite.phone).not("user_id", "is", null);
    const earlier = (rows ?? []) as { id: string; user_id: string; status: string }[];
    let existing: string | null = null;
    for (const r of earlier) {
      const { data } = await svc.auth.admin.getUserById(r.user_id);
      if (data?.user?.email?.toLowerCase() === email) { existing = data.user.id; break; }
    }
    if (existing) {
      const elsewhere = earlier.some((r) => r.user_id === existing && r.status === "active" && r.id !== invite.id);
      const { data: asPatient } = await svc.from("patients").select("id").eq("user_id", existing).limit(1);
      if (elsewhere || asPatient?.length) return NextResponse.json({ error: "This number already runs another doctor's desk. Sign in with it first, then open this link again." }, { status: 409 });
      const { error } = await svc.auth.admin.updateUserById(existing, { password });
      if (error) return NextResponse.json({ error: "Couldn't set your password. Try again." }, { status: 500 });
      userId = existing;
    } else {
      const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: invite.name, phone: invite.phone } });
      if (error || !data.user) {
        return NextResponse.json({ error: "An account for this number already exists. Sign in first, then open this link again." }, { status: 409 });
      }
      userId = data.user.id;
    }
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
    if (signInErr) return NextResponse.json({ error: "Your password is set, but signing in failed. Sign in with your phone number." }, { status: 500 });
  }

  const { data: doctorAccount } = await svc.from("doctors").select("id").eq("user_id", userId).maybeSingle();
  if (doctorAccount) return NextResponse.json({ error: "This is a doctor's account. Sign out, then open the link again to make an assistant account." }, { status: 409 });
  const { data: other } = await svc.from("clinic_staff").select("id").eq("user_id", userId).eq("status", "active").neq("id", invite.id).limit(1);
  if (other?.length) return NextResponse.json({ error: "This account already runs another doctor's desk." }, { status: 409 });

  // Use the link once: it only works while its hash is still on the row.
  const { data: joined, error } = await svc.from("clinic_staff")
    .update({ user_id: userId, status: "active", joined_at: new Date().toISOString(), token_hash: null, token_expires: null })
    .eq("id", invite.id).eq("token_hash", token_hash).select("id");
  if (error || !joined?.length) return gone();
  return NextResponse.json({ redirect: "/desk" });
}
