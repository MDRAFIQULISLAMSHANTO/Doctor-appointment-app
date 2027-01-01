// POST /api/doctor/visits/:id/video
//   { peer, action: "poll" | "take" | "offer" | "leave", offer?, to?, ice? }  the call itself
//   { action: "phone" | "video" }   by phone instead, and back
//   { action: "link", send? }       the patient's link; `send` texts it again
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has016 } from "@/lib/schema";
import { notifyVideo, SITE, smsConfigured } from "@/lib/sms";
import { callRow, iceServers, isHere, isPeer, readSdp } from "@/lib/video/server";
import type { DoctorPoll, Sdp } from "@/lib/video/types";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { id } = await params;
  const db = ctx.svc;
  if (!(await has016(db))) return bad("Video opens after the database update.", 503);
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? "poll");
  const { data: a } = await db.from("appointments").select("id, status, visit_type, video_room").eq("id", id).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!a || a.visit_type !== "online" || !a.video_room) return bad("This isn't a video visit.", 404);
  const call = await callRow(db, a.id);
  const row = () => db.from("video_calls");
  const now = new Date().toISOString();

  if (action === "link") {
    let sent = false;
    if (body.send === true) {
      if (!smsConfigured()) return bad("Text messages aren't switched on. Copy the link and send it yourself.", 409);
      if (call.link_sent_at && Date.now() - new Date(call.link_sent_at).getTime() < 60_000) return bad("The link was just sent. Wait a minute.", 429);
      await row().update({ link_sent_at: now }).eq("appointment_id", a.id);
      await notifyVideo(db, a.id, ctx.doctor.sms_language === "bn" ? "bn" : "en");
      sent = true;
    }
    return NextResponse.json({ link: `${SITE}/v/${a.video_room}`, sent });
  }
  if (action === "phone" || action === "video") {
    await row().update({ mode: action, offer: null, answer: null, updated_at: now }).eq("appointment_id", a.id);
    return NextResponse.json({ mode: action });
  }

  const peer = body.peer;
  if (!isPeer(peer)) return bad("Refresh the page.");
  if (action === "leave") {
    await row().update({ doctor_peer: null, doctor_seen_at: null, offer: null, answer: null }).eq("appointment_id", a.id).eq("doctor_peer", peer);
    return NextResponse.json({ ok: true });
  }
  if (a.status !== "in-consultation") return bad("Start the visit first.", 409);

  const say = (x: DoctorPoll) => NextResponse.json(x, { headers: { "Cache-Control": "no-store" } });
  const mode = call.mode === "phone" ? "phone" : "video";
  if (action !== "take" && call.doctor_peer && call.doctor_peer !== peer && isHere(call.doctor_seen_at)) return say({ mode, patient: null, answer: null, busy: true });

  const patch: Record<string, unknown> = { doctor_peer: peer, doctor_seen_at: now, updated_at: now };
  if (action === "offer") {
    const offer = readSdp(body.offer, "offer");
    if (!offer || !isPeer(body.to)) return bad("Refresh the page.");
    Object.assign(patch, { offer: { ...offer, to: body.to }, answer: null });
  } else if (call.doctor_peer !== peer) Object.assign(patch, { offer: null, answer: null });
  await row().update(patch).eq("appointment_id", a.id);

  return say({
    mode,
    patient: isHere(call.patient_seen_at) ? (call.patient_peer as string | null) : null,
    answer: action === "offer" || call.doctor_peer !== peer ? null : ((call.answer as Sdp | null) ?? null),
    ...(body.ice ? { ice: await iceServers() } : {}),
  });
}
