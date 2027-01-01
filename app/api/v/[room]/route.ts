// POST /api/v/:room  { peer, action: "poll" | "join" | "answer" | "leave", answer?, ice? }
// The patient's side of a video visit. The link is the key: 128 random bits,
// sent only to the number the visit was booked on.
import { NextRequest, NextResponse } from "next/server";
import { has016 } from "@/lib/schema";
import { createServiceClient } from "@/lib/supabase/server";
import { arrive, callRow, findRoom, iceServers, isHere, isPeer, patientState, readSdp, waitingBefore } from "@/lib/video/server";
import type { PatientPoll, Sdp } from "@/lib/video/types";

const say = (x: PatientPoll) => NextResponse.json(x, { headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest, { params }: { params: Promise<{ room: string }> }) {
  const { room } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const peer = body?.peer;
  if (!isPeer(peer)) return NextResponse.json({ error: "Open the link again." }, { status: 400 });
  const db = createServiceClient();
  if (!(await has016(db))) return NextResponse.json({ error: "Video opens after the database update." }, { status: 503 });
  const found = await findRoom(db, room);
  const none: PatientPoll = { state: "gone", mode: "video", waiting: 0, offer: null };
  if (!found) return say(none);
  const { a } = found;
  let state = patientState(a);
  const action = String(body?.action ?? "poll");

  if (state === "gone" || state === "early") return say({ ...none, state });
  if (state === "done") {
    const { count } = await db.from("prescriptions").select("id", { count: "exact", head: true }).eq("appointment_id", a.id);
    // The call is over, so nothing about it is kept.
    await db.from("video_calls").update({ offer: null, answer: null, patient_peer: null, doctor_peer: null }).eq("appointment_id", a.id);
    return say({ ...none, state, rx: !!count });
  }

  const call = await callRow(db, a.id);
  if (action === "leave") {
    await db.from("video_calls").update({ patient_peer: null, patient_seen_at: null, offer: null, answer: null }).eq("appointment_id", a.id).eq("patient_peer", peer);
    return say({ ...none, state });
  }
  if (action !== "join" && call.patient_peer && call.patient_peer !== peer && isHere(call.patient_seen_at)) return say({ ...none, state, replaced: true });

  await arrive(db, a);
  state = patientState(a);
  const now = new Date().toISOString();
  await db.from("video_calls").update({ patient_peer: peer, patient_seen_at: now, updated_at: now }).eq("appointment_id", a.id);

  if (action === "answer") {
    const answer = readSdp(body?.answer, "answer");
    if (!answer) return NextResponse.json({ error: "Open the link again." }, { status: 400 });
    // Only for the offer that is still there.
    await db.from("video_calls").update({ answer }).eq("appointment_id", a.id).eq("offer->>id", answer.id);
  }
  const offer = call.offer as (Sdp & { to?: string }) | null;
  return say({
    state,
    mode: call.mode === "phone" ? "phone" : "video",
    waiting: state === "waiting" ? await waitingBefore(db, a) : 0,
    offer: state === "live" && call.mode !== "phone" && offer?.to === peer && isHere(call.doctor_seen_at) ? { id: offer.id, type: "offer", sdp: offer.sdp } : null,
    ...(body?.ice ? { ice: await iceServers() } : {}),
  });
}
