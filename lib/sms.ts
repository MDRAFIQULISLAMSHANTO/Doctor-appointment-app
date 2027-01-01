// Text messages to patients and assistants (Patient journey 5.16, 10.14;
// Front desk 14.11). Every message is kept in sms_outbox. When an SMS gateway
// is set up (SMS_API_KEY and SMS_SENDER_ID, a BulkSMSBD-style HTTP API at
// SMS_API_URL) it is sent at once; otherwise it stays "queued" and the front
// desk sees who to phone instead. Nothing here throws: a message that can't be
// sent never stops a booking.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";
import { isLang, longDate, pick, time, digits, type Lang } from "@/lib/i18n";

type Db = ReturnType<typeof createServiceClient>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export const SITE = (process.env.SITE_URL || "https://bookmydoc.online").replace(/\/$/, "");
export const smsConfigured = () => !!(process.env.SMS_API_KEY && process.env.SMS_SENDER_ID);

/** Straight to the gateway, kept nowhere. Only for codes; everything else uses queueSms. */
export async function send(to: string, body: string): Promise<{ ok: boolean; error?: string }> {
  if (!smsConfigured()) return { ok: false, error: "no-gateway" };
  // Sent as a form POST so the key, the patient's number and the message stay
  // out of URLs (and out of gateway and proxy access logs).
  const form = new URLSearchParams({
    api_key: process.env.SMS_API_KEY!,
    type: "text",
    number: to.startsWith("88") ? to : `88${to}`,
    senderid: process.env.SMS_SENDER_ID!,
    message: body,
  });
  try {
    const r = await fetch(process.env.SMS_API_URL || "https://bulksmsbd.net/api/smsapi", {
      method: "POST",
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    const text = await r.text();
    // BulkSMSBD answers {"response_code":202,...} for accepted messages.
    const ok = r.ok && (!/response_code/.test(text) || /"response_code"\s*:\s*202/.test(text));
    return ok ? { ok } : { ok, error: text.slice(0, 200) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "send failed" };
  }
}

const PER_NUMBER_A_DAY = 15; // room for a family with several bookings
const NOTICES_A_DAY = 3;

/**
 * Keep the message, and send it if a gateway is set up. Numbers aren't proven,
 * so one number never gets more than a day's fair share. The message is written
 * down before counting, so several at once can't slip past; if the count fails,
 * nothing is sent. Security notices ("number-changed") have a small allowance
 * of their own, so ordinary messages can't crowd them out. Needs migration 012.
 */
export async function queueSms(db: Db, m: { doctor_id?: string | null; appointment_id?: string | null; to: string; kind: string; body: string }) {
  try {
    const to = m.to.replace(/\D/g, "").replace(/^880(?=1)/, "0");
    if (!/^01\d{9}$/.test(to)) return;
    if (!(await has012(db))) return;
    const { data: row, error } = await db.from("sms_outbox")
      .insert({ doctor_id: m.doctor_id ?? null, appointment_id: m.appointment_id ?? null, to_phone: to, kind: m.kind, body: m.body, status: "queued" })
      .select("id").single();
    if (error || !row || !smsConfigured()) return;

    let result: { ok: boolean; error?: string };
    if (await overLimit(db, to, m.kind === "number-changed")) result = { ok: false, error: "daily-limit" };
    else result = await send(to, m.body);
    await db.from("sms_outbox").update({
      status: result.ok ? "sent" : "failed",
      error: result.ok ? null : result.error,
      sent_at: result.ok ? new Date().toISOString() : null,
    }).eq("id", row.id);
  } catch {
    // A message never blocks the action that caused it.
  }
}

async function overLimit(db: Db, to: string, notice: boolean) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const q = db.from("sms_outbox").select("id", { count: "exact", head: true }).eq("to_phone", to).in("status", ["queued", "sent"]).gte("created_at", since);
  const { count, error } = await (notice ? q.eq("kind", "number-changed") : q.neq("kind", "number-changed"));
  return !!error || count === null || count > (notice ? NOTICES_A_DAY : PER_NUMBER_A_DAY);
}

async function load(db: Db, appointmentId: string) {
  const { data } = await db.from("appointments").select("*, doctors(*), patients(*)").eq("id", appointmentId).maybeSingle();
  if (!data) return null;
  const a = data as Row;
  const d = (Array.isArray(a.doctors) ? a.doctors[0] : a.doctors) as Row | null;
  const p = (Array.isArray(a.patients) ? a.patients[0] : a.patients) as Row | null;
  const phone = String(a.guest_phone || p?.phone || "");
  // The language the patient chose for messages wins over the screen it came from.
  const own: Lang | null = isLang(p?.sms_language) ? p.sms_language : null;
  return { a, d, phone, own };
}

const linkOf = (a: Row) => (a.manage_token ? `${SITE}/b/${a.manage_token}` : `${SITE}/patient`);

/** "Booked with Dr. X, Monday 28 December, serial 4. Come at 6:00 PM. <link>" */
export async function notifyBooked(db: Db, appointmentId: string, asked: Lang) {
  const x = await load(db, appointmentId);
  if (!x) return;
  const { a, d, phone } = x;
  const lang = x.own ?? asked;
  const when = `${longDate(lang, a.date)}, ${time(lang, a.time_slot)}`;
  const body =
    a.visit_type === "online"
      ? pick(lang, `Booked: video visit with ${d?.name} on ${when}, serial ${a.serial_number}. Open this link at your time: ${linkOf(a)}`, `বুক হয়েছে: ${d?.name}-এর সাথে ভিডিও ভিজিট, ${when}, সিরিয়াল ${digits(lang, a.serial_number)}। সময়মতো এই লিংক খুলুন: ${linkOf(a)}`)
      : pick(lang, `Booked with ${d?.name} on ${when}, serial ${a.serial_number}. Your booking: ${linkOf(a)}`, `বুক হয়েছে: ${d?.name}, ${when}, সিরিয়াল ${digits(lang, a.serial_number)}। আপনার বুকিং: ${linkOf(a)}`);
  await queueSms(db, { doctor_id: a.doctor_id, appointment_id: a.id, to: phone, kind: "booked", body });
}

/** The doctor is ready (or the link got lost): the video link itself. */
export async function notifyVideo(db: Db, appointmentId: string, asked: Lang) {
  const x = await load(db, appointmentId);
  if (!x?.a.video_room) return;
  const { a, d, phone } = x;
  const lang = x.own ?? asked;
  const link = `${SITE}/v/${a.video_room}`;
  await queueSms(db, {
    doctor_id: a.doctor_id, appointment_id: a.id, to: phone, kind: "video",
    body: a.status === "in-consultation"
      ? pick(lang, `${d?.name} is ready to see you by video. Open ${link}`, `${d?.name} ভিডিওতে আপনার অপেক্ষায় আছেন। খুলুন: ${link}`)
      : pick(lang, `Your video visit with ${d?.name}: ${longDate(lang, a.date)}, ${time(lang, a.time_slot)}. Open ${link}`, `${d?.name}-এর সাথে ভিডিও ভিজিট: ${longDate(lang, a.date)}, ${time(lang, a.time_slot)}। খুলুন: ${link}`),
  });
}

/** The evening before. Says when and where, never why. */
export async function notifyTomorrow(db: Db, appointmentId: string) {
  const x = await load(db, appointmentId);
  if (!x || x.d?.active === false) return;
  const { a, d, phone } = x;
  const lang = x.own ?? "bn";
  const when = `${longDate(lang, a.date)}, ${time(lang, a.time_slot)}`;
  const online = a.visit_type === "online" && a.video_room;
  const link = online ? `${SITE}/v/${a.video_room}` : linkOf(a);
  await queueSms(db, {
    doctor_id: a.doctor_id, appointment_id: a.id, to: phone, kind: "tomorrow",
    body: online
      ? pick(lang, `Tomorrow: video visit with ${d?.name}, ${when}. Open this link at your time: ${link}`, `আগামীকাল: ${d?.name}-এর সাথে ভিডিও ভিজিট, ${when}। সময়মতো এই লিংক খুলুন: ${link}`)
      : pick(lang, `Tomorrow: ${d?.name}, ${when}, serial ${a.serial_number}. Can't come? Move or cancel: ${link}`, `আগামীকাল: ${d?.name}, ${when}, সিরিয়াল ${digits(lang, a.serial_number)}। আসতে না পারলে সময় বদলান বা বাতিল করুন: ${link}`),
  });
}

/** Moved by the patient or the chamber. */
export async function notifyMoved(db: Db, appointmentId: string, asked: Lang, byChamber: boolean) {
  const x = await load(db, appointmentId);
  if (!x) return;
  const { a, d, phone } = x;
  const lang = x.own ?? asked;
  const when = `${longDate(lang, a.date)}, ${time(lang, a.time_slot)}`;
  const body = byChamber
    ? pick(lang, `${d?.name}'s chamber moved your booking to ${when}, serial ${a.serial_number}. To change it: ${linkOf(a)}`, `${d?.name}-এর চেম্বার আপনার বুকিং ${when}-এ সরিয়েছে, সিরিয়াল ${digits(lang, a.serial_number)}। বদলাতে: ${linkOf(a)}`)
    : pick(lang, `Your booking with ${d?.name} is now ${when}, serial ${a.serial_number}. ${linkOf(a)}`, `${d?.name}-এর সাথে আপনার বুকিং এখন ${when}, সিরিয়াল ${digits(lang, a.serial_number)}। ${linkOf(a)}`);
  await queueSms(db, { doctor_id: a.doctor_id, appointment_id: a.id, to: phone, kind: "moved", body });
}

/** Cancelled; when the chamber cancelled, the patient can choose a new day. */
export async function notifyCancelled(db: Db, appointmentId: string, asked: Lang, byChamber: boolean, reason?: string | null) {
  const x = await load(db, appointmentId);
  if (!x) return;
  const { a, d, phone } = x;
  const lang = x.own ?? asked;
  const when = longDate(lang, a.date);
  const body = byChamber
    ? pick(lang, `${d?.name} can't see patients on ${when}${reason ? ` (${reason})` : ""}. Your booking is cancelled. Choose a new day: ${linkOf(a)}`, `${d?.name} ${when} রোগী দেখতে পারবেন না${reason ? ` (${reason})` : ""}। আপনার বুকিং বাতিল হয়েছে। নতুন দিন বেছে নিন: ${linkOf(a)}`)
    : pick(lang, `Your booking with ${d?.name} on ${when} is cancelled.`, `${d?.name}-এর সাথে ${when}-এর বুকিং বাতিল হয়েছে।`);
  await queueSms(db, { doctor_id: a.doctor_id, appointment_id: a.id, to: phone, kind: "cancelled", body });
}

/** The doctor left BookMyDoc: there is no new day to choose here. */
export async function notifyLeft(db: Db, appointmentId: string, asked: Lang) {
  const x = await load(db, appointmentId);
  if (!x) return;
  const { a, d, phone } = x;
  const lang = x.own ?? asked;
  const when = longDate(lang, a.date);
  const call = String(d?.chamber_phone || d?.phone || "");
  const body = pick(
    lang,
    `Your booking with ${d?.name} on ${when} is cancelled. The doctor no longer takes bookings on BookMyDoc.${call ? ` Call the chamber: ${call}` : ""}`,
    `${d?.name}-এর সাথে ${when}-এর বুকিং বাতিল হয়েছে। ডাক্তার BookMyDoc-এ আর বুকিং নিচ্ছেন না।${call ? ` চেম্বারে কল করুন: ${digits(lang, call)}` : ""}`,
  );
  await queueSms(db, { doctor_id: a.doctor_id, appointment_id: a.id, to: phone, kind: "cancelled", body });
}
