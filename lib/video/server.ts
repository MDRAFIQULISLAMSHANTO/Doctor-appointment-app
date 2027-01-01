// Video visits (Patient journey 7.20–7.34, Doctor 7.25–7.31). The two browsers
// find each other through one row in video_calls and then talk directly; the
// picture and sound never pass through BookMyDoc and nothing is recorded.
//
// The doctor's browser makes an offer for the patient's browser (its `peer`
// id); the patient's answers it. A reload or a dropped line gives a new peer
// or a new offer, so the same steps also repair a call.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";
import { clinicNow } from "@/lib/booking/slots";
import { minutesUntil } from "@/lib/booking/manage";
import type { PatientState, Sdp } from "./types";

type Db = ReturnType<typeof createServiceClient>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

/** A browser that hasn't asked for this long has gone. */
const HERE_MS = 15_000;
/** Joining this close to the time counts as arriving. */
const ARRIVES_MINUTES = 60;

export const isPeer = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
export const isRoom = (v: string) => /^[A-Za-z0-9_-]{16,64}$/.test(v);
export const isHere = (seen: string | null | undefined) => !!seen && Date.now() - new Date(seen).getTime() < HERE_MS;

/** A session description from a browser, or null if it isn't one. */
export function readSdp(v: unknown, type: "offer" | "answer"): Sdp | null {
  const o = v as Partial<Sdp> | null;
  if (!o || typeof o !== "object" || !isPeer(o.id) || typeof o.sdp !== "string") return null;
  if (!o.sdp.startsWith("v=0") || o.sdp.length > 60_000) return null;
  return { id: o.id, type, sdp: o.sdp };
}

let cached: { at: number; servers: RTCIceServer[] } | null = null;
/**
 * How browsers find a way to each other. A relay (TURN_KEY_ID and
 * TURN_KEY_TOKEN, from Cloudflare Realtime) also connects people whose mobile
 * network blocks direct calls; without one they fall back to a phone call.
 */
export async function iceServers(): Promise<RTCIceServer[]> {
  const stun: RTCIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
  const { TURN_KEY_ID: id, TURN_KEY_TOKEN: token } = process.env;
  if (!id || !token) return stun;
  if (cached && Date.now() - cached.at < 3_600_000) return cached.servers;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 6 * 3600 }),
      signal: AbortSignal.timeout(4000),
    });
    const j = (await r.json()) as { iceServers?: RTCIceServer | RTCIceServer[] };
    if (!r.ok || !j.iceServers) return stun;
    // Browsers block port 53, and waiting for it only slows the start.
    const servers = [j.iceServers].flat()
      .map((s) => ({ ...s, urls: [s.urls].flat().filter((u) => !/:53(\?|$)/.test(u)) }))
      .filter((s) => s.urls.length);
    cached = { at: Date.now(), servers };
    return servers;
  } catch {
    return stun;
  }
}

export async function findRoom(db: Db, room: string) {
  if (!isRoom(room)) return null;
  const { data } = await db.from("appointments").select("id, doctor_id, patient_id, guest_name, guest_phone, date, time_slot, status, session, serial_number, doctors(name, slug, phone, chamber_phone, theme_color, user_id), patients(name, phone)").eq("video_room", room).eq("visit_type", "online").maybeSingle();
  if (!data) return null;
  const a = data as Row;
  const d = (Array.isArray(a.doctors) ? a.doctors[0] : a.doctors) as Row | null;
  const p = (Array.isArray(a.patients) ? a.patients[0] : a.patients) as Row | null;
  return d ? { a, d, p } : null;
}

/** What the patient's page shows, before anything about the line itself. */
export function patientState(a: Row): PatientState {
  const today = clinicNow().date;
  if (a.status === "checked-out") return "done";
  if (!["scheduled", "checked-in", "in-consultation"].includes(a.status)) return "gone";
  if (a.date > today) return "early";
  if (a.date < today) return "gone";
  return a.status === "in-consultation" ? "live" : "waiting";
}

export async function callRow(db: Db, appointmentId: string): Promise<Row> {
  const { data } = await db.from("video_calls").select("*").eq("appointment_id", appointmentId).maybeSingle();
  if (data) return data as Row;
  await db.from("video_calls").upsert({ appointment_id: appointmentId }, { onConflict: "appointment_id", ignoreDuplicates: true });
  return { appointment_id: appointmentId, mode: "video" };
}

/** Joining near the time counts as arriving, like telling the desk. */
export async function arrive(db: Db, a: Row) {
  if (a.status !== "scheduled" || minutesUntil(a.date, a.time_slot) > ARRIVES_MINUTES) return;
  const { data } = await db.from("appointments").update({ status: "checked-in", checked_in_at: new Date().toISOString() }).eq("id", a.id).eq("status", "scheduled").select("id");
  if (data?.length) a.status = "checked-in";
}

/** How many are waiting before this person in the same session. */
export async function waitingBefore(db: Db, a: Row) {
  const { count } = await db.from("appointments").select("id", { count: "exact", head: true })
    .eq("doctor_id", a.doctor_id).eq("date", a.date).eq("session", a.session ?? 1).in("status", ["checked-in", "in-consultation"]).lt("serial_number", a.serial_number ?? 0);
  return count ?? 0;
}
