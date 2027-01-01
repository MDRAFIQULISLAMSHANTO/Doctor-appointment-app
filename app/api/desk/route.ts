// The front desk: for the doctor's assistant, and for a doctor running the
// desk themselves. Only what the desk needs: name, phone, serial, time, status
// and payment. Never prescriptions, complaints, notes or history.
// GET  /api/desk                       today: list, sessions, who needs a new day, who to phone
// GET  /api/desk?from=…&to=…           bookings between two dates
// GET  /api/desk?phone=01…             people this clinic knows on a number
// GET  /api/desk?slots=YYYY-MM-DD      that day's times
// GET  /api/desk?ahead=1               free times of the next two weeks
// GET  /api/desk?patient=<visit id>    visits and no-shows before, and fee changes
// GET  /api/desk?close=1|2             what closing that session would record
// POST /api/desk { action, id?, … }    see lib/booking/desk (runAction)
import { NextRequest, NextResponse } from "next/server";
import { getActor } from "@/lib/booking/actor";
import { closeSummary, DESK_AHEAD_DAYS, needNewDay, onNumber, runAction } from "@/lib/booking/desk";
import { closures, daySlots, weekSchedule } from "@/lib/booking/server";
import { clinicNow, isIsoDate, plusDays, sessionsOf, weekday } from "@/lib/booking/slots";
import { bad, profilesFor, toPatient, type DoctorCtx } from "@/lib/doctor/server";
import { feesOf } from "@/lib/fees";
import { has012 } from "@/lib/schema";
import { smsConfigured } from "@/lib/sms";
import { bdMobile } from "@/lib/staff";

const PATIENT = "patients(id, name, phone, age, gender, patient_code)";
const BASIC = `id, date, serial_number, time_slot, status, fee, visit_type, service, is_manual, checked_in_at, guest_name, guest_phone, guest_age, guest_gender, patient_id, ${PATIENT}`;
const COLS = `session, emergency, called_at, paid_amount, paid_method, paid_at, cancel_reason, cancelled_by, needs_new_day, ${BASIC}`;
const OFFLINE_DAYS = 14;
const isId = (v: string | null): v is string => !!v && /^[0-9a-f-]{36}$/i.test(v);
const noDesk = () => NextResponse.json({ error: "Your access to this desk has ended. Ask the doctor for a new link." }, { status: 401 });

const withoutLink = (body: string) => body.replace(/\s*(To change it|Choose a new day|বদলাতে|নতুন দিন বেছে নিন):\s*(?=https?:)/g, " ").replace(/https?:\/\/\S+/g, "").trim();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
async function shapeAll(ctx: DoctorCtx, rows: Row[]) {
  const profiles = await profilesFor(ctx, rows.map((r) => r.patient_id));
  return rows.map((r) => {
    // The name this clinic knows them by, never another clinic's copy.
    const p = toPatient(Array.isArray(r.patients) ? r.patients[0] : r.patients, r.patient_id ? profiles.get(r.patient_id) : null);
    return {
      id: r.id, date: r.date, serial: r.serial_number ?? null, time: r.time_slot, status: r.status, session: r.session ?? 1,
      emergency: !!r.emergency, called_at: r.called_at ?? null, paid_amount: r.paid_amount ?? null, paid_method: r.paid_method ?? null,
      fee: r.fee ?? null, online: r.visit_type === "online", service: r.service ?? null, walk_in: !!r.is_manual,
      cancel_reason: r.cancel_reason ?? null, cancelled_by: r.cancelled_by ?? null, needs_new_day: !!r.needs_new_day,
      name: p?.name ?? r.guest_name ?? "Patient", phone: (p?.phone ?? r.guest_phone) || null, code: p?.patient_code ?? null,
      age: p?.age ?? r.guest_age ?? null, gender: p?.gender ?? r.guest_gender ?? null,
    };
  });
}

export async function GET(req: NextRequest) {
  const a = await getActor();
  if (!a) return noDesk();
  const { ctx } = a;
  const db = ctx.svc;
  const full = await has012(db);
  const now = clinicNow();
  const sp = req.nextUrl.searchParams;
  const cols: string = full ? COLS : BASIC;

  const phone = sp.get("phone");
  if (phone !== null) {
    const n = bdMobile(phone);
    const people = n ? await onNumber(ctx, n) : [];
    return NextResponse.json({ people: people.map((p) => ({ id: p.id, name: p.name, code: p.patient_code, age: p.age, gender: p.gender })) });
  }

  const slots = sp.get("slots");
  if (slots !== null) {
    if (!isIsoDate(slots) || slots < now.date || slots > plusDays(now.date, DESK_AHEAD_DAYS)) return bad("Choose a day.");
    const day = await daySlots(db, ctx.doctor.id, slots);
    return NextResponse.json({ closed: day.closed, slots: day.slots });
  }

  // Free times of the coming days, kept on the device for booking requests without internet.
  if (sp.get("ahead") !== null) {
    const dates = Array.from({ length: OFFLINE_DAYS }, (_, i) => plusDays(now.date, i));
    const days = await Promise.all(dates.map((d) => daySlots(db, ctx.doctor.id, d)));
    return NextResponse.json({ days: Object.fromEntries(dates.map((d, i) => [d, days[i].closed ? [] : days[i].slots.filter((x) => x.available)])) });
  }

  const close = sp.get("close");
  if (close !== null) {
    if (!full) return bad("This opens after the database update.", 503);
    try {
      return NextResponse.json({ summary: await closeSummary(ctx, now.date, close === "2" ? 2 : 1) });
    } catch {
      return bad("Couldn't add up the session. Try again.", 500);
    }
  }

  const visit = sp.get("patient");
  if (visit !== null) {
    if (!isId(visit)) return bad("Choose a patient.");
    const { data: v } = await db.from("appointments").select("id, patient_id").eq("id", visit).eq("doctor_id", ctx.doctor.id).maybeSingle();
    if (!v) return bad("That booking wasn't found.", 404);
    const count = (status: string) => db.from("appointments").select("id", { count: "exact", head: true }).eq("doctor_id", ctx.doctor.id).eq("patient_id", v.patient_id).eq("status", status);
    const [seen, missed, fees] = await Promise.all([
      v.patient_id ? count("checked-out") : null,
      v.patient_id ? count("no-show") : null,
      full ? db.from("fee_changes").select("from_fee, to_fee, reason, changed_by, created_at").eq("appointment_id", v.id).order("created_at", { ascending: false }).limit(10) : null,
    ]);
    return NextResponse.json({ seen: seen?.count ?? 0, missed: missed?.count ?? 0, fee_changes: fees?.data ?? [] });
  }

  const from = sp.get("from");
  const to = sp.get("to");
  if (from !== null || to !== null) {
    if (!isIsoDate(from) || !isIsoDate(to) || to < from) return bad("Choose the days.");
    // The assistant sees the past week and what's coming, not the whole history.
    if (!a.isDoctor && (from < plusDays(now.date, -7) || to > plusDays(now.date, DESK_AHEAD_DAYS))) return bad(`Choose days from last week to ${DESK_AHEAD_DAYS} days ahead.`);
    const { data, error } = await db.from("appointments").select(cols).eq("doctor_id", ctx.doctor.id).gte("date", from).lte("date", to)
      .order("date").order("serial_number", { ascending: true, nullsFirst: false }).limit(1000);
    if (error) return bad("Couldn't load the bookings.", 500);
    return NextResponse.json({ visits: await shapeAll(ctx, (data ?? []) as Row[]) });
  }

  const [{ data, error }, week, off, closes, waiting, calls] = await Promise.all([
    db.from("appointments").select(cols).eq("doctor_id", ctx.doctor.id).eq("date", now.date)
      .order("serial_number", { ascending: true, nullsFirst: false }).order("created_at").limit(400),
    weekSchedule(db, ctx.doctor.id),
    closures(db, ctx.doctor.id, now.date, now.date),
    full ? db.from("session_closes").select("session, closed_at, closed_by, summary").eq("doctor_id", ctx.doctor.id).eq("date", now.date) : null,
    needNewDay(ctx),
    // Without an SMS gateway these people still have to be told by phone.
    full ? db.from("sms_outbox").select("id, appointment_id, to_phone, kind, body, status, created_at").eq("doctor_id", ctx.doctor.id)
      .in("status", ["queued", "failed"]).in("kind", ["moved", "cancelled"]).gte("created_at", `${plusDays(now.date, -3)}T00:00:00Z`).order("created_at", { ascending: false }).limit(100) : null,
  ]);
  if (error) return bad("Couldn't load today's list.", 500);
  const shut = new Set(off.map((c) => c.session));
  return NextResponse.json({
    full, date: now.date, minutes: now.minutes, sms: smsConfigured(),
    me: { name: a.name, doctor: a.isDoctor },
    doctor: { name: ctx.doctor.name, slug: ctx.doctor.slug, currency: ctx.doctor.currency ?? "৳" },
    fees: feesOf(ctx.doctor as Row),
    sessions: sessionsOf(week[weekday(now.date)]).map((s) => ({ ...s, off: shut.has(null) || shut.has(s.n) })),
    closed: closes?.data ?? [],
    visits: await shapeAll(ctx, (data ?? []) as unknown as Row[]),
    need_new_day: await shapeAll(ctx, waiting),
    // The booking link in the message is the patient's own key, so it stays out.
    calls: ((calls?.data ?? []) as { body: string }[]).map((c) => ({ ...c, body: withoutLink(c.body) })),
  });
}

export async function POST(req: NextRequest) {
  const a = await getActor();
  if (!a) return noDesk();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const r = await runAction(a, body);
  if (!r.ok) return bad(r.error, r.status);
  // A walk-in already waiting is news to the desk, not a success.
  if (body?.action === "walk-in" && r.existing) return bad(`${r.name} is already on today's list.`, 409);
  return NextResponse.json(r);
}
