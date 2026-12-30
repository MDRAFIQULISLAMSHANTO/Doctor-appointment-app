// DELETE /api/patient/visits/:id { reason?, lang? } → cancel an upcoming
// booking for one of this account's people, up to 1 hour before. The same
// rules as the booking's own link (/api/b/<token>/cancel); this one also
// covers older bookings that have no link.
import { NextRequest, NextResponse } from "next/server";
import { freeSlot } from "@/lib/booking/desk";
import { CHANGE_CUTOFF_MINUTES, minutesUntil } from "@/lib/booking/manage";
import { fail, getAccount, signedOut } from "@/lib/patient/portal";
import { has012, has014 } from "@/lib/schema";
import { notifyCancelled } from "@/lib/sms";

// PATCH /api/patient/visits/:id { hidden: true } → take a cancelled booking off
// this account's list. The chamber's own record isn't touched.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const ids = acc.people.map((p) => p.id);
  if (body?.hidden !== true || !ids.length || !/^[0-9a-f-]{36}$/i.test(id)) return fail("That booking wasn't found.", 404);
  if (!(await has014(acc.svc))) return fail("This opens after the next update.", 503);
  const { data, error } = await acc.svc.from("appointments").update({ hidden_by_patient: true }).eq("id", id).in("patient_id", ids).eq("status", "cancelled").select("id");
  if (error) return fail("Couldn't remove it. Try again.", 500);
  if (!data?.length) return fail("Only cancelled bookings can be removed from the list.", 409);
  return NextResponse.json({ ok: true });
}

const REASONS = new Set(["better", "cant-make-it", "mistake", "other-doctor", "other"]);

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const bn = body?.lang === "bn";
  const t = (en: string, b: string) => (bn ? b : en);
  const missing = () => fail(t("That booking wasn't found.", "বুকিংটি পাওয়া যায়নি।"), 404);
  const ids = acc.people.map((p) => p.id);
  if (!ids.length || !/^[0-9a-f-]{36}$/i.test(id)) return missing();

  const { data: a } = await acc.svc.from("appointments").select("id, doctor_id, date, time_slot, status, patient_id").eq("id", id).in("patient_id", ids).maybeSingle();
  if (!a) return missing();
  if (a.status !== "scheduled") return fail(t("Only bookings that haven't started can be cancelled.", "শুরু হয়নি এমন বুকিংই শুধু বাতিল করা যায়।"), 409);
  const until = minutesUntil(a.date, a.time_slot);
  if (until < 0) return fail(t("That booking is in the past.", "এই বুকিংয়ের সময় পার হয়ে গেছে।"), 409);
  if (until < CHANGE_CUTOFF_MINUTES) return fail(t("It's less than 1 hour to your time. Call the chamber to cancel.", "আপনার সময়ের ১ ঘণ্টারও কম বাকি। বাতিল করতে চেম্বারে ফোন করুন।"), 409);

  const full = await has012(acc.svc);
  const reason = REASONS.has(body?.reason) ? (body.reason as string) : "other";
  const { data: done, error } = await acc.svc
    .from("appointments")
    .update({ status: "cancelled", ...(full ? { cancelled_by: "patient", cancelled_at: new Date().toISOString(), cancel_reason: reason } : {}) })
    .eq("id", a.id).eq("status", "scheduled").select("id");
  if (error) return fail(t("Couldn't cancel it. Try again.", "বাতিল করা যায়নি। আবার চেষ্টা করুন।"), 500);
  if (!done?.length) return fail(t("This booking just changed. Refresh the page.", "বুকিংটি এইমাত্র বদলেছে। পেজটি রিফ্রেশ করুন।"), 409);
  await freeSlot(acc.svc, a.doctor_id, a.date, a.time_slot);
  await notifyCancelled(acc.svc, a.id, bn ? "bn" : "en", false);
  return NextResponse.json({ ok: true });
}
