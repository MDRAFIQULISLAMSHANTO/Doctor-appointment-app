// POST /api/b/<token>/cancel { reason, lang } — the patient cancels from the
// booking's own link (Patient journey 5.8–5.10). Up to 1 hour before.
import { NextRequest, NextResponse } from "next/server";
import { freeSlot } from "@/lib/booking/desk";
import { CHANGE_CUTOFF_MINUTES, findByToken, minutesUntil } from "@/lib/booking/manage";
import { notifyCancelled } from "@/lib/sms";
import { createServiceClient } from "@/lib/supabase/server";

const REASONS = new Set(["better", "cant-make-it", "mistake", "other-doctor", "other"]);

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = await req.json().catch(() => ({}));
  const bn = body.lang === "bn";
  const t = (en: string, b: string) => (bn ? b : en);
  const db = createServiceClient();
  const found = await findByToken(db, token);
  if (!found) return NextResponse.json({ error: t("This booking link isn't right.", "বুকিংয়ের লিংকটি সঠিক নয়।") }, { status: 404 });
  const { a } = found;
  if (a.status === "cancelled") return NextResponse.json({ ok: true });
  if (a.status !== "scheduled") return NextResponse.json({ error: t("This visit can't be cancelled now.", "এই ভিজিট এখন বাতিল করা যাবে না।") }, { status: 409 });
  if (minutesUntil(a.date, a.time_slot) < CHANGE_CUTOFF_MINUTES) return NextResponse.json({ error: t("It's less than 1 hour to your time. Call the chamber to cancel.", "আপনার সময়ের ১ ঘণ্টারও কম বাকি। বাতিল করতে চেম্বারে ফোন করুন।"), code: "too-late" }, { status: 409 });

  const reason = typeof body.reason === "string" && REASONS.has(body.reason) ? body.reason : "other";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";
  const { data: done, error } = await db
    .from("appointments")
    .update({ status: "cancelled", cancel_reason: note ? `${reason}: ${note}` : reason, cancelled_by: "patient", cancelled_at: new Date().toISOString() })
    .eq("id", a.id)
    .eq("status", "scheduled")
    .eq("date", a.date)
    .eq("time_slot", a.time_slot)
    .select("id");
  if (error) return NextResponse.json({ error: t("Couldn't cancel it. Try again.", "বাতিল করা যায়নি। আবার চেষ্টা করুন।") }, { status: 500 });
  if (!done?.length) return NextResponse.json({ error: t("This booking just changed. Refresh the page.", "বুকিংটি এইমাত্র বদলেছে। পেজটি রিফ্রেশ করুন।") }, { status: 409 });
  // Free the time for someone else.
  await freeSlot(db, a.doctor_id, a.date, a.time_slot);
  await notifyCancelled(db, a.id, bn ? "bn" : "en", false, null);
  return NextResponse.json({ ok: true });
}
