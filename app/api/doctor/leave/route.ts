import { NextRequest, NextResponse } from "next/server";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { clinicNow } from "@/lib/booking/slots";
import { bad, getDoctor, unauthorised, type DoctorCtx } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { notifyLeft } from "@/lib/sms";

const REASONS = ["not-practising", "other-app", "too-costly", "too-hard", "other"];

const coming = (ctx: DoctorCtx) =>
  ctx.svc.from("appointments").select("id", { count: "exact", head: true })
    .eq("doctor_id", ctx.doctor.id).eq("status", "scheduled").gte("date", clinicNow().date);

// GET → { coming }: how many bookings leaving would cancel.
export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { count, error } = await coming(ctx);
  if (error || count === null) return bad("Couldn't check your bookings. Try again.", 500);
  return NextResponse.json({ coming: count });
}

// POST { password, reason, note?, expect } → "Leave BookMyDoc for good".
// The page goes off, bookings still to come are cancelled and those patients
// told, and assistants lose the desk. Nothing is deleted: the doctor can still
// sign in to read and print records, and publishing the page again undoes it.
// Safe to repeat if it stopped halfway.
export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const db = ctx.svc;
  if (!(await has012(db))) return bad("This opens after the database update.", 503);
  const body = await req.json().catch(() => ({}));
  if (!REASONS.includes(body?.reason)) return bad("Choose why you're leaving.");
  if (!ctx.user.email) return bad("Sign in again, then try once more.", 401);

  const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: wrong } = await probe.auth.signInWithPassword({ email: ctx.user.email, password: typeof body.password === "string" ? body.password : "" });
  if (wrong) return bad("Your password isn't right.");
  await probe.auth.signOut();

  // More bookings than the doctor agreed to cancel: ask again with the new number.
  const { count, error: countError } = await coming(ctx);
  if (countError || count === null) return bad("Couldn't check your bookings. Try again.", 500);
  if (count > (typeof body.expect === "number" ? body.expect : 0)) {
    return NextResponse.json({ error: "More patients have booked since you opened this.", coming: count }, { status: 409 });
  }

  // The page goes first, so nobody can book while the rest happens.
  const note = typeof body.note === "string" ? body.note.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const { error } = await db.from("doctors")
    .update({ published: false, left_at: ctx.doctor.left_at ?? new Date().toISOString(), leave_reason: note ? `${body.reason}: ${note}` : body.reason })
    .eq("id", ctx.doctor.id);
  if (error) return bad("Couldn't close your page. Nothing was changed. Try again.", 500);

  const stopped = await db.from("clinic_staff")
    .update({ status: "removed", removed_at: new Date().toISOString(), token_hash: null, token_expires: null })
    .eq("doctor_id", ctx.doctor.id).neq("status", "removed");
  if (stopped.error) return bad("Your page is off, but your assistants still have the desk. Try again.", 500);

  let cancelled = 0;
  const lang = ctx.doctor.sms_language === "bn" ? "bn" : "en";
  const why = lang === "bn" ? "ডাক্তার BookMyDoc-এ আর বুকিং নিচ্ছেন না" : "The doctor no longer takes bookings on BookMyDoc";
  for (let round = 0; round < 50; round++) {
    const { data: next, error: readError } = await db.from("appointments").select("id")
      .eq("doctor_id", ctx.doctor.id).eq("status", "scheduled").gte("date", clinicNow().date).limit(100);
    if (readError) return bad("Your page is off, but some bookings are still there. Try again.", 500);
    if (!next?.length) break;
    const { data, error: cancelError } = await db.from("appointments")
      .update({ status: "cancelled", cancelled_by: "chamber", cancel_reason: why, cancelled_at: new Date().toISOString(), needs_new_day: false })
      .in("id", next.map((a: { id: string }) => a.id)).eq("doctor_id", ctx.doctor.id).eq("status", "scheduled").select("id, date, time_slot");
    if (cancelError) return bad("Your page is off, but some bookings are still there. Try again.", 500);
    const rows = (data ?? []) as { id: string; date: string; time_slot: string }[];
    cancelled += rows.length;
    await Promise.all(rows.map((a) => db.from("booked_slots").delete().eq("doctor_id", ctx.doctor.id).eq("date", a.date).eq("time_slot", a.time_slot)));
    await Promise.all(rows.map((a) => notifyLeft(db, a.id, lang)));
  }
  return NextResponse.json({ ok: true, cancelled });
}

// DELETE → come back: the page goes on again and takes bookings. Assistants are
// invited again by the doctor.
export async function DELETE() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("This opens after the database update.", 503);
  const { error } = await ctx.svc.from("doctors").update({ left_at: null, leave_reason: null, published: true, published_at: new Date().toISOString() }).eq("id", ctx.doctor.id).not("left_at", "is", null);
  if (error) return bad("Couldn't open your page again. Try again.", 500);
  return NextResponse.json({ ok: true });
}
