// What the chamber does to a visit, in one place: the front desk and the
// doctor's own screens both come through runAction(), so a move, a cancel or
// a fee works the same whoever did it. Every action re-checks the visit's
// status in the update itself, so two people pressing at once can't undo each
// other's work.
import "server-only";
import { ensurePatient, noPhonePatient, doctorHasPatient, phoneForms, profilesFor, toPatient, type DoctorCtx } from "@/lib/doctor/server";
import type { Patient } from "@/lib/doctor/types";
import { feesOf } from "@/lib/fees";
import { has012, has016 } from "@/lib/schema";
import { notifyBooked, notifyCancelled, notifyMoved } from "@/lib/sms";
import { bdMobile } from "@/lib/staff";
import { closures, daySlots, newToken, weekSchedule } from "./server";
import { clinicNow, isIsoDate, minutesToLabel, parseTime, plusDays, sessionOfTime, sessionsOf, weekday, type DaySchedule } from "./slots";

type Db = DoctorCtx["svc"];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Body = Record<string, unknown>;

/**
 * Who is doing it: the doctor, or the assistant at the front desk. `ref` is the
 * change's own number (sending it twice never counts twice); `late` is when it
 * was really done, for work saved offline and sent afterwards.
 */
export type Actor = { ctx: DoctorCtx; name: string; isDoctor: boolean; ref?: string; late?: Date };
export const whenOf = (a: Actor) => a.late ?? new Date();
export type Done = { ok: true; id?: string; existing?: boolean; [k: string]: unknown } | { ok: false; error: string; status: number };

export const PAY_METHODS = ["cash", "bkash", "nagad", "free"] as const;
export const CANCEL_REASONS = ["patient-phone", "patient-chamber", "doctor-away", "chamber-closed", "duplicate", "other"] as const;
export const FEE_REASONS = ["wrong-service", "discount", "extra-service", "other"] as const;
/** How far ahead the chamber can book or move someone. */
export const DESK_AHEAD_DAYS = 90;

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const no = (error: string, status = 400): Done => ({ ok: false, error, status });
export const amountOf = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000 ? n : null;
};

/** A visit made offline is known by its change's number until it is saved here. */
export async function realId(db: Db, doctorId: string, id: unknown): Promise<string | null> {
  if (isId(id)) return id;
  const ref = typeof id === "string" && /^local:[A-Za-z0-9-]{16,64}$/.test(id) ? id.slice(6) : null;
  if (!ref || !(await has012(db))) return null;
  const { data: own } = await db.from("appointments").select("id").eq("doctor_id", doctorId).eq("client_ref", ref).maybeSingle();
  if (own) return own.id;
  if (!(await has016(db))) return null;
  // They were on the list already, so no new visit was made for them.
  const { data: sent } = await db.from("device_changes").select("result").eq("doctor_id", doctorId).eq("ref", ref).maybeSingle();
  const found = (sent?.result as { id?: unknown } | null)?.id;
  return isId(found) ? found : null;
}

/** The visit this very change already made, if it got through before. */
async function madeBy(a: Actor, v12: boolean) {
  if (!a.ref || !v12) return null;
  const { data } = await a.ctx.svc.from("appointments").select("id, serial_number, date, time_slot").eq("doctor_id", a.ctx.doctor.id).eq("client_ref", a.ref).maybeSingle();
  return data;
}

/** The session a walk-in joins: the one running now, or the next one today. */
export function sessionNow(s: DaySchedule, minutes: number): 1 | 2 {
  const [first, second] = sessionsOf(s);
  if (!second) return first?.n ?? 1;
  return minutes >= parseTime(first.end) ? second.n : first.n;
}

export async function nextSerial(db: Db, doctorId: string, date: string, session: number, v12: boolean) {
  let q = db.from("appointments").select("serial_number").eq("doctor_id", doctorId).eq("date", date);
  if (v12) q = q.eq("session", session);
  const { data } = await q.order("serial_number", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  return (data?.serial_number ?? 0) + 1;
}

/** Let a time go, unless another live booking still holds it. */
export async function freeSlot(db: Db, doctorId: string, date: string, slot: string) {
  const { count, error } = await db.from("appointments").select("id", { count: "exact", head: true })
    .eq("doctor_id", doctorId).eq("date", date).eq("time_slot", slot)
    .not("is_manual", "is", true).not("status", "in", "(cancelled,no-show)");
  if (error || count) return;
  await db.from("booked_slots").delete().eq("doctor_id", doctorId).eq("date", date).eq("time_slot", slot);
}

/** Hold a time that is really free: open that day, not past, not taken. */
async function holdSlot(db: Db, doctorId: string, date: unknown, slot: unknown): Promise<{ ok: true; date: string; slot: string; session: 1 | 2 } | { ok: false; error: string; status: number }> {
  const today = clinicNow().date;
  if (!isIsoDate(date) || typeof slot !== "string" || !slot) return { ok: false, error: "Choose a day and time.", status: 400 };
  if (date < today || date > plusDays(today, DESK_AHEAD_DAYS)) return { ok: false, error: `Choose a day in the next ${DESK_AHEAD_DAYS} days.`, status: 400 };
  const day = await daySlots(db, doctorId, date);
  if (day.closed) return { ok: false, error: "The chamber is closed that day. Choose another.", status: 409 };
  const s = day.slots.find((x) => x.slot === slot);
  if (!s || s.past || !s.available) return { ok: false, error: "That time was just taken. Choose another.", status: 409 };
  const { error } = await db.from("booked_slots").insert({ doctor_id: doctorId, date, time_slot: slot });
  if (error) return { ok: false, error: error.code === "23505" ? "That time was just taken. Choose another." : "Couldn't hold that time. Try again.", status: error.code === "23505" ? 409 : 500 };
  return { ok: true, date, slot, session: sessionOfTime(day.schedule, slot) };
}

/** The person a walk-in or phone booking is for: known here, new on a number, or without a phone. */
async function personOf(ctx: DoctorCtx, body: Body): Promise<Patient | string> {
  if (isId(body.patient_id)) {
    if (!(await doctorHasPatient(ctx, body.patient_id))) return "That patient wasn't found.";
    const { data } = await ctx.svc.from("patients").select("*").eq("id", body.patient_id).maybeSingle();
    if (!data) return "That patient wasn't found.";
    // No link yet means they booked here themselves, so they share their profile.
    await ctx.svc.from("doctor_patients").upsert({ doctor_id: ctx.doctor.id, patient_id: data.id, shares_profile: true }, { onConflict: "doctor_id,patient_id", ignoreDuplicates: true });
    return toPatient(data, (await profilesFor(ctx, [data.id])).get(data.id))!;
  }
  const name = text(body.name, 80);
  if (!name) return "Enter the patient's name.";
  const n = body.age === "" || body.age === null || body.age === undefined ? NaN : Number(body.age);
  const age = Number.isFinite(n) ? Math.max(0, Math.min(130, Math.round(n))) : null;
  const gender = typeof body.gender === "string" ? body.gender : null;
  try {
    if (body.no_phone === true) return await noPhonePatient(ctx, { name, age, gender });
    const phone = bdMobile(body.phone);
    if (!phone) return "Enter the patient's mobile number, like 01XXXXXXXXX.";
    return await ensurePatient(ctx, { phone, name, age, gender });
  } catch {
    return "Couldn't save the patient. Try again.";
  }
}

export const serviceOf = (ctx: DoctorCtx, body: Body) => {
  const fees = feesOf(ctx.doctor as Row);
  return fees.find((f) => f.id === body.service_id) ?? fees[0] ?? null;
};
const smsLang = (ctx: DoctorCtx) => (ctx.doctor.sms_language === "bn" ? "bn" : "en") as "en" | "bn";

/** Someone arrived without a booking: they wait in the session running now. */
export async function addWalkIn(a: Actor, body: Body): Promise<Done> {
  const { ctx } = a;
  const db = ctx.svc;
  const v12 = await has012(db);
  const made = await madeBy(a, v12);
  if (made) return { ok: true, id: made.id, serial: made.serial_number, name: text(body.name, 80) };
  const now = clinicNow(whenOf(a));
  const who = await personOf(ctx, body);
  if (typeof who === "string") return no(who);
  const { data: there } = await db.from("appointments").select("id").eq("doctor_id", ctx.doctor.id).eq("patient_id", who.id).eq("date", now.date)
    .not("status", "in", "(cancelled,no-show,left-early)").limit(1).maybeSingle();
  if (there) return { ok: true, id: there.id, existing: true, name: who.name };

  const session = sessionNow((await weekSchedule(db, ctx.doctor.id))[weekday(now.date)], now.minutes);
  const service = serviceOf(ctx, body);
  const row: Row = {
    doctor_id: ctx.doctor.id, patient_id: who.id, date: now.date, time_slot: minutesToLabel(now.minutes),
    service: service?.name ?? (ctx.doctor.specialty || "Consultation"), visit_type: "in-person",
    status: "checked-in", checked_in_at: whenOf(a).toISOString(), is_manual: true, fee: service?.fee ?? 0,
    problem_text: body.keep_health === false ? null : text(body.problem, 2000) || null,
    serial_number: await nextSerial(db, ctx.doctor.id, now.date, session, v12),
  };
  if (v12) Object.assign(row, { session, emergency: body.emergency === true, client_ref: a.ref ?? null });
  const { data, error } = await db.from("appointments").insert(row).select("id, serial_number").single();
  if (error) return no("Couldn't add the patient. Try again.", 500);
  return { ok: true, id: data.id, serial: data.serial_number, name: who.name };
}

/** A booking the chamber makes for someone, on the phone or for coming back. */
export async function bookFor(a: Actor, body: Body): Promise<Done> {
  const { ctx } = a;
  const db = ctx.svc;
  const v12 = await has012(db);
  const made = await madeBy(a, v12);
  if (made) return { ok: true, id: made.id, serial: made.serial_number, date: made.date, time: made.time_slot, name: text(body.name, 80) };
  const who = await personOf(ctx, body);
  if (typeof who === "string") return no(who);
  if (isIsoDate(body.date)) {
    const { data: same } = await db.from("appointments").select("id, time_slot").eq("doctor_id", ctx.doctor.id).eq("patient_id", who.id).eq("date", body.date)
      .in("status", ["scheduled", "checked-in", "in-consultation"]).limit(1).maybeSingle();
    if (same) return no(`${who.name} is already booked that day, at ${same.time_slot}.`, 409);
  }
  const held = await holdSlot(db, ctx.doctor.id, body.date, body.time_slot);
  if (!held.ok) return held;
  const service = serviceOf(ctx, body);
  const row: Row = {
    doctor_id: ctx.doctor.id, patient_id: who.id, date: held.date, time_slot: held.slot,
    service: service?.name ?? (ctx.doctor.specialty || "Consultation"), visit_type: "in-person", status: "scheduled",
    fee: service?.fee ?? 0, problem_text: body.keep_health === false ? null : text(body.problem, 2000) || null,
    serial_number: await nextSerial(db, ctx.doctor.id, held.date, held.session, v12),
  };
  if (v12) Object.assign(row, { session: held.session, manage_token: newToken(), client_ref: a.ref ?? null });
  const { data, error } = await db.from("appointments").insert(row).select("id, serial_number").single();
  if (error) {
    await freeSlot(db, ctx.doctor.id, held.date, held.slot);
    return no("Couldn't book it. Try again.", 500);
  }
  await notifyBooked(db, data.id, smsLang(ctx));
  return { ok: true, id: data.id, serial: data.serial_number, date: held.date, time: held.slot, name: who.name };
}

/** Move a booking: the new time is held first, so nobody ends up with neither. */
async function move(a: Actor, v: Row, date: unknown, slot: unknown): Promise<Done> {
  const { ctx } = a;
  const db = ctx.svc;
  const v12 = await has012(db);
  // A booking the chamber cancelled (doctor away) can still be given a new day.
  const waitingForDay = v.status === "cancelled" && v.needs_new_day === true;
  if (!["scheduled", "no-show", "left-early"].includes(v.status) && !waitingForDay) return no("Only a booking that hasn't started can be moved.", 409);
  if (v.status === "scheduled" && v.date === date && v.time_slot === slot) return { ok: true, id: v.id };
  const held = await holdSlot(db, ctx.doctor.id, date, slot);
  if (!held.ok) return held;
  const patch: Row = { date: held.date, time_slot: held.slot, status: "scheduled", checked_in_at: null, serial_number: await nextSerial(db, ctx.doctor.id, held.date, held.session, v12) };
  if (v12) Object.assign(patch, { session: held.session, ...(v.video_room ? { video_room: newToken() } : {}), needs_new_day: false, called_at: null, cancel_reason: null, cancelled_by: null, cancelled_at: null });
  // The chamber's own move doesn't use up the patient's two moves.
  const { data, error } = await db.from("appointments").update(patch).eq("id", v.id).eq("doctor_id", ctx.doctor.id).eq("status", v.status).eq("date", v.date).select("id");
  if (error || !data?.length) {
    await freeSlot(db, ctx.doctor.id, held.date, held.slot);
    return error ? no("Couldn't move it. Try again.", 500) : no("Someone already changed this booking. The list is up to date now.", 409);
  }
  await freeSlot(db, ctx.doctor.id, v.date, v.time_slot);
  await notifyMoved(db, v.id, smsLang(ctx), true);
  return { ok: true, id: v.id, date: held.date, time: held.slot };
}

async function cancel(a: Actor, v: Row, body: Body): Promise<Done> {
  const db = a.ctx.svc;
  if (!["scheduled", "checked-in", "in-consultation"].includes(v.status)) return no("This booking can't be cancelled now.", 409);
  const reason = (CANCEL_REASONS as readonly unknown[]).includes(body.reason) ? (body.reason as string) : "other";
  const note = text(body.note, 200);
  const asked = reason === "patient-phone" || reason === "patient-chamber";
  const patch: Row = { status: "cancelled" };
  if (await has012(db)) {
    Object.assign(patch, {
      cancelled_by: asked ? "patient" : "chamber", cancelled_at: new Date().toISOString(), called_at: null,
      cancel_reason: note ? `${reason}: ${note}` : reason, needs_new_day: reason === "doctor-away" || reason === "chamber-closed",
    });
  }
  const { data, error } = await db.from("appointments").update(patch).eq("id", v.id).eq("doctor_id", a.ctx.doctor.id).eq("status", v.status).select("id");
  if (error) return no("Couldn't cancel it. Try again.", 500);
  if (!data?.length) return no("Someone already changed this booking. The list is up to date now.", 409);
  await freeSlot(db, a.ctx.doctor.id, v.date, v.time_slot);
  // A double booking is only tidied up; the patient still comes for the other one.
  if (reason !== "duplicate") await notifyCancelled(db, v.id, smsLang(a.ctx), !asked);
  return { ok: true, id: v.id };
}

/** Undo a cancel: only if its time is still free. */
async function restore(a: Actor, v: Row): Promise<Done> {
  const db = a.ctx.svc;
  if (v.status !== "cancelled") return no("This booking isn't cancelled.", 409);
  const held = await holdSlot(db, a.ctx.doctor.id, v.date, v.time_slot);
  if (!held.ok) return no("That time is no longer free. Book a new time instead.", 409);
  const patch: Row = { status: "scheduled" };
  if (await has012(db)) Object.assign(patch, { cancelled_by: null, cancelled_at: null, cancel_reason: null, needs_new_day: false });
  const { data, error } = await db.from("appointments").update(patch).eq("id", v.id).eq("doctor_id", a.ctx.doctor.id).eq("status", "cancelled").select("id");
  if (error || !data?.length) {
    await freeSlot(db, a.ctx.doctor.id, v.date, v.time_slot);
    return no("Couldn't bring it back. Try again.", error ? 500 : 409);
  }
  await notifyBooked(db, v.id, smsLang(a.ctx));
  return { ok: true, id: v.id };
}

/** A different service or amount than booked, always with a reason. */
async function changeFee(a: Actor, v: Row, body: Body): Promise<Done> {
  const db = a.ctx.svc;
  if (v.paid_at && !a.isDoctor) return no("This fee is already taken. Ask the doctor to change it.", 409);
  const reason = (FEE_REASONS as readonly unknown[]).includes(body.reason) ? (body.reason as string) : "";
  if (!reason) return no("Say why the fee is different.");
  const service = feesOf(a.ctx.doctor as Row).find((f) => f.id === body.service_id) ?? null;
  const amount = amountOf(body.amount) ?? service?.fee ?? null;
  if (amount === null) return no("Enter the amount in whole taka.");
  const note = text(body.note, 200);
  const patch: Row = { fee: amount, ...(service ? { service: service.name } : {}) };
  if (v.paid_at) Object.assign(patch, { paid_amount: amount, ...(amount > 0 && v.paid_method === "free" ? { paid_method: "cash" } : {}) });
  let q = db.from("appointments").update(patch).eq("id", v.id).eq("doctor_id", a.ctx.doctor.id);
  q = v.paid_at ? q.eq("paid_at", v.paid_at) : q.is("paid_at", null);
  const { data, error } = await q.select("id");
  if (error) return no("Couldn't change the fee. Try again.", 500);
  if (!data?.length) return no("Someone already changed this fee. The list is up to date now.", 409);
  await db.from("fee_changes").insert({
    doctor_id: a.ctx.doctor.id, appointment_id: v.id, from_service: v.service ?? null, from_fee: v.paid_at ? v.paid_amount : v.fee ?? null,
    to_service: patch.service ?? v.service ?? null, to_fee: amount, reason: note ? `${reason}: ${note}` : reason, changed_by: a.name,
  });
  return { ok: true, id: v.id };
}

/** The first open day after `after` with a free time. */
async function nextFree(db: Db, doctorId: string, after: string) {
  for (let i = 1; i <= 30; i++) {
    const date = plusDays(after, i);
    const day = await daySlots(db, doctorId, date);
    const s = day.slots.find((x) => x.available && !x.past);
    if (s) return { date, slot: s.slot };
  }
  return null;
}

/** The reason kept when a fee was given back. */
const MONEY_BACK = "money-back";
/** Work sent late: if the visit is already there, or past it, there is nothing left to do. */
const ALREADY: Record<string, string[]> = {
  "check-in": ["checked-in", "in-consultation", "checked-out"], "undo-check-in": ["scheduled"], "no-show": ["no-show"], "undo-no-show": ["scheduled"],
  call: ["in-consultation", "checked-out"], uncall: ["in-consultation", "checked-out"], "back-to-waiting": ["checked-in"],
  "left-early": ["left-early"], "undo-left-early": ["checked-in"], emergency: ["in-consultation", "checked-out"], "not-emergency": ["in-consultation", "checked-out"],
};
/** After money went back, only the doctor can open the visit or take a fee again. */
const REOPENS = new Set(["paid", "restore", "check-in", "undo-no-show", "undo-left-early", "change-fee"]);

/** Simple changes of status: from which statuses, and what is written. */
function simple(action: string, now: string): { from: string[]; patch: Row; v12?: boolean } | null {
  switch (action) {
    case "check-in": return { from: ["scheduled", "no-show"], patch: { status: "checked-in", checked_in_at: now } };
    case "undo-check-in": return { from: ["checked-in"], patch: { status: "scheduled", checked_in_at: null } };
    // From "in-consultation": a video patient who never joined.
    case "no-show": return { from: ["scheduled", "checked-in", "in-consultation"], patch: { status: "no-show" } };
    case "undo-no-show": return { from: ["no-show"], patch: { status: "scheduled" } };
    case "call": return { from: ["checked-in"], patch: { called_at: now }, v12: true };
    case "uncall": return { from: ["checked-in"], patch: { called_at: null }, v12: true };
    case "back-to-waiting": return { from: ["in-consultation"], patch: { status: "checked-in" } };
    case "emergency": return { from: ["scheduled", "checked-in"], patch: { emergency: true }, v12: true };
    case "not-emergency": return { from: ["scheduled", "checked-in"], patch: { emergency: false }, v12: true };
    case "left-early": return { from: ["checked-in", "in-consultation"], patch: { status: "left-early", called_at: null }, v12: true };
    case "undo-left-early": return { from: ["left-early"], patch: { status: "checked-in" }, v12: true };
    case "no-new-day": return { from: ["cancelled", "left-early"], patch: { needs_new_day: false }, v12: true };
    default: return null;
  }
}

/** Two people took a fee for one visit, one of them offline: someone has to say which is right. */
async function secondPayment(a: Actor, v: Row, amount: number, method: string): Promise<Done> {
  const db = a.ctx.svc;
  if (!a.late || !(await has016(db))) return no("This fee is already saved.", 409);
  if (v.paid_amount === amount && v.paid_method === method) return { ok: true, id: v.id };
  const { error } = await db.from("sync_conflicts").insert({
    doctor_id: a.ctx.doctor.id, appointment_id: v.id, kind: "payment",
    first: { amount: v.paid_amount, method: v.paid_method, by: v.paid_by, at: v.paid_at },
    second: { amount, method, by: a.name, at: a.late.toISOString() },
  });
  return error ? no("Couldn't save the fee. Try again.", 500) : { ok: true, id: v.id, conflict: true };
}

export async function runAction(a: Actor, body: Body | null): Promise<Done> {
  const db = a.ctx.svc;
  const doctorId = a.ctx.doctor.id;
  const action = typeof body?.action === "string" ? body.action : "";
  if (!body || !action) return no("Unknown action.");
  const v12 = await has012(db);
  const later = () => no("This opens after the database update.", 503);

  if (action === "walk-in") return addWalkIn(a, body);
  if (action === "book") return bookFor(a, body);
  if (action === "move-all") {
    if (!v12) return later();
    const waiting = await needNewDay(a.ctx);
    let moved = 0;
    for (const w of waiting) {
      const spot = await nextFree(db, doctorId, clinicNow().date);
      if (!spot) break;
      const r = await move(a, w, spot.date, spot.slot);
      if (r.ok) moved++;
    }
    return { ok: true, moved, left: waiting.length - moved };
  }
  if (action === "close-session") return v12 ? closeSession(a, body) : later();
  if (action === "called-patient") {
    if (!v12) return later();
    if (!isId(body.id)) return no("Choose a message.");
    const { error } = await db.from("sms_outbox").update({ status: "called" }).eq("id", body.id).eq("doctor_id", doctorId).in("status", ["queued", "failed"]);
    return error ? no("Couldn't save. Try again.", 500) : { ok: true };
  }

  const id = await realId(db, doctorId, body.id);
  if (!id) return typeof body.id === "string" && body.id.startsWith("local:") ? no("That booking wasn't found.", 404) : no("Choose a patient.");
  const { data: v } = await db.from("appointments").select("*").eq("id", id).eq("doctor_id", doctorId).maybeSingle();
  if (!v) return no("That booking wasn't found.", 404);

  if (v12 && !a.isDoctor && REOPENS.has(action)) {
    const { count, error } = await db.from("fee_changes").select("id", { count: "exact", head: true }).eq("appointment_id", v.id).eq("reason", MONEY_BACK)
      // A booking since moved to a new day starts afresh.
      .gte("created_at", `${v.date}T00:00:00+06:00`);
    if (error) return no("Couldn't save. Try again.", 500);
    if (count) return no("Money was given back for this visit. Ask the doctor, or add the patient again.", 409);
  }

  if (action === "move") return move(a, v, body.date, body.time_slot);
  if (action === "cancel") return cancel(a, v, body);
  if (action === "restore") return restore(a, v);
  if (action === "change-fee") return v12 ? changeFee(a, v, body) : later();

  const now = whenOf(a).toISOString();
  if (action === "paid") {
    if (!v12) return later();
    const method = (PAY_METHODS as readonly unknown[]).includes(body.method) ? (body.method as string) : null;
    if (!method) return no("Choose how they paid.");
    const amount = method === "free" ? 0 : amountOf(body.amount);
    if (amount === null) return no("Enter the amount in whole taka.");
    if (v.paid_at) return secondPayment(a, v, amount, method);
    if (["cancelled", "no-show"].includes(v.status)) return no("This visit isn't open, so no fee can be taken.", 409);
    const { data, error } = await db.from("appointments").update({ paid_amount: amount, paid_method: method, paid_at: now, paid_by: a.name })
      .eq("id", v.id).eq("doctor_id", doctorId).is("paid_at", null).select("id");
    if (error) return no("Couldn't save the fee. Try again.", 500);
    if (data?.length) return { ok: true, id: v.id };
    const { data: fresh } = await db.from("appointments").select("*").eq("id", v.id).maybeSingle();
    return fresh?.paid_at ? secondPayment(a, fresh, amount, method) : no("This fee is already saved.", 409);
  }
  if (action === "money-back") {
    if (!v12) return later();
    if (!v.paid_at || !v.paid_amount) return no("No fee was taken for this visit.", 409);
    if (!["cancelled", "left-early", "no-show"].includes(v.status) && !a.isDoctor) return no("Only the doctor can give money back for a finished visit.", 409);
    // Written down first: money never leaves the record without who and how much.
    const log = await db.from("fee_changes").insert({ doctor_id: doctorId, appointment_id: v.id, from_service: v.service ?? null, from_fee: v.paid_amount, to_service: v.service ?? null, to_fee: 0, reason: MONEY_BACK, changed_by: a.name }).select("id").single();
    if (log.error) return no("Couldn't save. Try again.", 500);
    const { data, error } = await db.from("appointments").update({ paid_amount: null, paid_method: null, paid_at: null, paid_by: null })
      .eq("id", v.id).eq("doctor_id", doctorId).eq("status", v.status).eq("paid_at", v.paid_at).select("id");
    if (error || !data?.length) {
      await db.from("fee_changes").delete().eq("id", log.data.id);
      return error ? no("Couldn't save. Try again.", 500) : no("Someone already changed this fee. The list is up to date now.", 409);
    }
    return { ok: true, id: v.id };
  }

  const s = simple(action, now);
  if (!s) return no("Unknown action.");
  if (s.v12 && !v12) return later();
  // Arrivals, calls and no-shows are about today's list.
  if (action !== "no-new-day" && v.date !== clinicNow(whenOf(a)).date) return no("That patient isn't on today's list.", 409);
  if (a.late && ALREADY[action]?.includes(v.status)) return { ok: true, id: v.id };
  if (!s.from.includes(v.status)) return no("Someone already changed this patient. The list is up to date now.", 409);
  const { data, error } = await db.from("appointments").update(s.patch).eq("id", v.id).eq("doctor_id", doctorId).in("status", s.from).select("id");
  if (error) return no("Couldn't save. Try again.", 500);
  return data?.length ? { ok: true, id: v.id } : no("Someone already changed this patient. The list is up to date now.", 409);
}

/** Bookings the chamber couldn't keep, still without a new day (last 30 days on). */
export async function needNewDay(ctx: DoctorCtx): Promise<Row[]> {
  if (!(await has012(ctx.svc))) return [];
  const { data } = await ctx.svc.from("appointments").select("*, patients(*)").eq("doctor_id", ctx.doctor.id).eq("needs_new_day", true)
    .in("status", ["cancelled", "left-early"]).gte("date", plusDays(clinicNow().date, -30)).order("date").order("serial_number").limit(200);
  const list = (data ?? []) as Row[];
  if (!list.length) return [];
  // Someone who already booked again themselves needs nothing more.
  const { data: ahead } = await ctx.svc.from("appointments").select("patient_id, guest_phone, guest_name").eq("doctor_id", ctx.doctor.id)
    .gte("date", clinicNow().date).in("status", ["scheduled", "checked-in", "in-consultation", "checked-out"]).limit(1000);
  const key = (r: Row) => r.patient_id ?? `${String(r.guest_phone ?? "").replace(/\D/g, "")}|${String(r.guest_name ?? "").trim().toLowerCase()}`;
  const again = new Set(((ahead ?? []) as Row[]).map(key));
  return list.filter((r) => !again.has(key(r)));
}

export type CloseSummary = {
  date: string; session: number; seen: number; no_shows: number; cancelled: number; unseen: number; not_arrived: number;
  fees: number; collected: number; given_back: number; by_method: Record<string, number>; unpaid: { id: string; name: string; serial: number | null; fee: number }[];
};

/** Who came and what was taken in one session. */
export async function closeSummary(ctx: DoctorCtx, date: string, session: number): Promise<CloseSummary> {
  const { data, error } = await ctx.svc.from("appointments").select("id, status, serial_number, fee, paid_amount, paid_method, patient_id, guest_name, patients(*)")
    .eq("doctor_id", ctx.doctor.id).eq("date", date).eq("session", session).order("serial_number").limit(500);
  // A failed read must never look like an empty session.
  if (error) throw new Error("Couldn't read the session.");
  const rows = (data ?? []) as Row[];
  const profiles = await profilesFor(ctx, rows.map((r) => r.patient_id));
  const nameOf = (r: Row) => toPatient(Array.isArray(r.patients) ? r.patients[0] : r.patients, profiles.get(r.patient_id))?.name ?? r.guest_name ?? "Patient";
  const { data: back, error: backError } = await ctx.svc.from("fee_changes").select("appointment_id, from_fee").eq("doctor_id", ctx.doctor.id).eq("reason", MONEY_BACK).gte("created_at", `${plusDays(date, -1)}T00:00:00Z`).limit(1000);
  if (backError) throw new Error("Couldn't read the session.");
  const ids = new Set(rows.map((r) => r.id));
  const by: Record<string, number> = {};
  for (const r of rows) if (r.paid_method && r.paid_method !== "free") by[r.paid_method] = (by[r.paid_method] ?? 0) + (r.paid_amount ?? 0);
  const n = (s: string) => rows.filter((r) => r.status === s).length;
  const done = rows.filter((r) => r.status === "checked-out");
  return {
    date, session, seen: done.length, no_shows: n("no-show"), cancelled: n("cancelled"), unseen: n("checked-in") + n("in-consultation"), not_arrived: n("scheduled"),
    fees: done.reduce((t, r) => t + (r.paid_method ? r.paid_amount ?? 0 : r.fee ?? 0), 0),
    collected: Object.values(by).reduce((t, x) => t + x, 0), by_method: by,
    given_back: ((back ?? []) as Row[]).filter((r) => ids.has(r.appointment_id)).reduce((t, r) => t + (r.from_fee ?? 0), 0),
    unpaid: done.filter((r) => !r.paid_method && (r.fee ?? 0) > 0).map((r) => ({ id: r.id, name: nameOf(r), serial: r.serial_number ?? null, fee: r.fee })),
  };
}

/**
 * Close a session: people who never arrived become no-shows; people who came
 * but weren't seen get a new day (their link, or the next free day). With
 * `leave` the doctor is stopping early, so bookings still to come today are
 * the chamber's to rearrange, not no-shows, and online booking stops too.
 */
async function closeSession(a: Actor, body: Body): Promise<Done> {
  const db = a.ctx.svc;
  const doctorId = a.ctx.doctor.id;
  const today = clinicNow().date;
  const session = body.session === 2 ? 2 : 1;
  const leave = body.leave === true;
  const auto = body.unseen === "next-free";
  const reason = text(body.reason, 120);
  if (leave && !reason) return no("Say why, so patients know.");
  const { data: closed } = await db.from("session_closes").select("id").eq("doctor_id", doctorId).eq("date", today).eq("session", session).maybeSingle();
  if (closed) return no("This session is already closed.", 409);

  const inRoom = await db.from("appointments").select("id", { count: "exact", head: true }).eq("doctor_id", doctorId).eq("date", today).eq("session", session).eq("status", "in-consultation");
  if (inRoom.error) return no("Couldn't read the list. Try again.", 500);
  if (inRoom.count) return no("Someone is still with the doctor. Finish that visit, or send them back to waiting, then close.", 409);

  if (leave) {
    const off = await closures(db, doctorId, today, today);
    if (!off.some((c) => c.session === null || c.session === session)) {
      const { error } = await db.from("doctor_blocked_dates").insert({ doctor_id: doctorId, date: today, session, reason, kind: "left-early" });
      if (error && error.code !== "23505") return no("Couldn't stop today's bookings. Try again.", 500);
    }
  }
  const of = () => db.from("appointments").select("*").eq("doctor_id", doctorId).eq("date", today).eq("session", session);
  const [{ data: here, error: e1 }, { data: absent, error: e2 }] = await Promise.all([of().eq("status", "checked-in"), of().eq("status", "scheduled")]);
  if (e1 || e2) return no("Couldn't read the list. Try again.", 500);
  const rearrange = [...((here ?? []) as Row[]), ...(leave ? ((absent ?? []) as Row[]) : [])];

  if (!leave && absent?.length) {
    const { error } = await db.from("appointments").update({ status: "no-show" }).in("id", absent.map((r: Row) => r.id)).eq("doctor_id", doctorId).eq("status", "scheduled");
    if (error) return no("Couldn't mark who didn't come. Try again.", 500);
  }
  let moved = 0;
  let told = 0;
  for (const v of rearrange) {
    const patch = { status: "cancelled", cancelled_by: "chamber", cancelled_at: new Date().toISOString(), cancel_reason: reason || "The session ended before your turn", needs_new_day: true, called_at: null };
    const { data } = await db.from("appointments").update(patch).eq("id", v.id).eq("doctor_id", doctorId).eq("status", v.status).select("*");
    if (!data?.length) continue;
    await freeSlot(db, doctorId, v.date, v.time_slot);
    if (auto) {
      const spot = await nextFree(db, doctorId, today);
      if (spot && (await move(a, data[0], spot.date, spot.slot)).ok) { moved++; continue; }
    }
    await notifyCancelled(db, v.id, smsLang(a.ctx), true);
    told++;
  }
  let summary: CloseSummary;
  try {
    summary = await closeSummary(a.ctx, today, session);
  } catch {
    return no("Couldn't add up the session. Try again.", 500);
  }
  const { error } = await db.from("session_closes").insert({ doctor_id: doctorId, date: today, session, closed_by: a.name, summary: { ...summary, left_early: leave, reason: reason || null, moved, told } });
  if (error && error.code !== "23505") return no("Couldn't close the session. Try again.", 500);
  return { ok: true, summary, moved, told };
}

/** People this clinic knows on a number, for picking who is visiting. */
export async function onNumber(ctx: DoctorCtx, phone: string): Promise<Patient[]> {
  const { data } = await ctx.svc.from("doctor_patients").select("patient_id, name, age, gender, allergies, blood_group, shares_profile, patients!inner(*)")
    .eq("doctor_id", ctx.doctor.id).in("patients.phone", phoneForms(phone)).limit(20);
  return ((data ?? []) as Row[]).map((r) => toPatient(Array.isArray(r.patients) ? r.patients[0] : r.patients, r)).filter((p): p is Patient => !!p);
}
