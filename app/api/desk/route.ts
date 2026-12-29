// The front desk, for the doctor's assistant. Today's list only, and only what
// the desk needs: name, phone, serial, time, status and payment. Never
// prescriptions, complaints, notes or history.
// GET  /api/desk
// POST /api/desk { action, id?, ... }
//   check-in  { id }                     booked patient has arrived
//   no-show   { id }                     didn't come
//   call      { id }                     call this patient in now
//   paid      { id, amount, method }     fee taken (cash | bkash | nagad | free)
//   walk-in   { name, phone, age?, gender? }
import { NextRequest, NextResponse } from "next/server";
import { bad, ensurePatient, profilesFor, toPatient } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { clinicNow, minutesToLabel } from "@/lib/booking/slots";
import { feesOf } from "@/lib/fees";
import { bdMobile, getStaff } from "@/lib/staff";

const COLS = "id, serial_number, time_slot, status, session, emergency, called_at, paid_amount, paid_method, paid_at, fee, visit_type, service, is_manual, checked_in_at, guest_name, guest_phone, patient_id, patients(id, name, phone, age, gender, patient_code)";
const BASIC = "id, serial_number, time_slot, status, fee, visit_type, service, is_manual, checked_in_at, guest_name, guest_phone, patient_id, patients(id, name, phone, age, gender, patient_code)";
const METHODS = new Set(["cash", "bkash", "nagad", "free"]);
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const noDesk = () => NextResponse.json({ error: "Your access to this desk has ended. Ask the doctor for a new link." }, { status: 401 });

type Row = Record<string, unknown> & { patients?: unknown };
function shape(r: Row, profiles: Awaited<ReturnType<typeof profilesFor>>) {
  // The name this clinic knows them by, never another clinic's copy.
  const raw = (Array.isArray(r.patients) ? r.patients[0] : r.patients) as Parameters<typeof toPatient>[0];
  const p = toPatient(raw, r.patient_id ? profiles.get(r.patient_id as string) : null);
  return {
    id: r.id, serial: r.serial_number ?? null, time: r.time_slot, status: r.status, session: r.session ?? 1,
    emergency: !!r.emergency, called_at: r.called_at ?? null, paid_amount: r.paid_amount ?? null, paid_method: r.paid_method ?? null,
    fee: r.fee ?? null, visit_type: r.visit_type ?? "in-person", service: r.service ?? null, walk_in: !!r.is_manual,
    name: p?.name ?? (r.guest_name as string | null) ?? "Patient", phone: p?.phone ?? (r.guest_phone as string | null) ?? null, code: p?.patient_code ?? null,
  };
}

export async function GET() {
  const s = await getStaff();
  if (!s) return noDesk();
  const full = await has012(s.svc);
  const today = clinicNow().date;
  const { data, error } = await s.svc.from("appointments").select(full ? COLS : BASIC)
    .eq("doctor_id", s.doctor.id).eq("date", today)
    .order("serial_number", { ascending: true, nullsFirst: false }).order("created_at").limit(400);
  if (error) return bad("Couldn't load today's list.", 500);
  const rows = (data ?? []) as unknown as Row[];
  const profiles = await profilesFor(s.ctx, rows.map((r) => r.patient_id as string | null));
  return NextResponse.json({
    full, date: today,
    me: { name: s.staff.name },
    doctor: { name: s.doctor.name, slug: s.doctor.slug, currency: s.doctor.currency ?? "৳" },
    fees: feesOf(s.doctor),
    visits: rows.map((r) => shape(r, profiles)),
  });
}

export async function POST(req: NextRequest) {
  const s = await getStaff();
  if (!s) return noDesk();
  const full = await has012(s.svc);
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "";
  const today = clinicNow().date;
  const now = new Date().toISOString();

  if (action === "walk-in") {
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
    const phone = bdMobile(body?.phone);
    if (!name) return bad("Enter the patient's name.");
    if (!phone) return bad("Enter the patient's mobile number, like 01XXXXXXXXX.");
    const age = body?.age !== undefined && body.age !== "" && Number.isFinite(Number(body.age)) ? Math.max(0, Math.min(130, Math.round(Number(body.age)))) : null;
    let patient;
    try {
      patient = await ensurePatient(s.ctx, { phone, name, age, gender: typeof body?.gender === "string" ? body.gender : null });
    } catch {
      return bad("Couldn't save the patient. Try again.", 500);
    }
    const { data: existing } = await s.svc.from("appointments").select("id").eq("doctor_id", s.doctor.id).eq("patient_id", patient.id)
      .eq("date", today).not("status", "in", "(cancelled,no-show)").limit(1).maybeSingle();
    if (existing) return bad(`${patient.name} is already on today's list.`, 409);
    const { data: last } = await s.svc.from("appointments").select("serial_number").eq("doctor_id", s.doctor.id).eq("date", today)
      .order("serial_number", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
    const { error } = await s.svc.from("appointments").insert({
      doctor_id: s.doctor.id, patient_id: patient.id, date: today, time_slot: minutesToLabel(clinicNow().minutes),
      service: s.doctor.specialty || "Consultation", visit_type: "in-person", status: "checked-in", checked_in_at: now,
      serial_number: (last?.serial_number ?? 0) + 1, is_manual: true, fee: 0,
    });
    if (error) return bad("Couldn't add the patient. Try again.", 500);
    return NextResponse.json({ ok: true });
  }

  if (!isId(body?.id)) return bad("Choose a patient.");
  const { data: visit } = await s.svc.from("appointments").select(full ? "id, status, date, paid_at" : "id, status, date").eq("id", body.id).eq("doctor_id", s.doctor.id).maybeSingle();
  if (!visit || visit.date !== today) return bad("That patient isn't on today's list.", 404);

  let patch: Record<string, unknown>;
  let from: string[];
  switch (action) {
    case "check-in":
      patch = { status: "checked-in", checked_in_at: now }; from = ["scheduled", "no-show"]; break;
    case "no-show":
      patch = { status: "no-show" }; from = ["scheduled"]; break;
    case "call":
      if (!full) return bad("Calling patients in opens after the database update.", 503);
      patch = { called_at: now }; from = ["checked-in"]; break;
    case "paid": {
      if (!full) return bad("Taking fees opens after the database update.", 503);
      const method = typeof body?.method === "string" && METHODS.has(body.method) ? body.method : null;
      const amount = method === "free" ? 0 : Number(body?.amount);
      if (!method) return bad("Choose how they paid.");
      if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000) return bad("Enter the amount in whole taka.");
      // Once taken, a fee is only changed by the doctor.
      if ((visit as { paid_at?: string | null }).paid_at) return bad("This fee is already saved. Ask the doctor to change it.", 409);
      patch = { paid_amount: amount, paid_method: method, paid_at: now, paid_by: s.staff.name, fee: amount };
      from = ["scheduled", "checked-in", "in-consultation", "checked-out"]; break;
    }
    default:
      return bad("Unknown action.");
  }
  if (!from.includes(visit.status)) return bad("Someone already changed this patient. The list is up to date now.", 409);
  let q = s.svc.from("appointments").update(patch).eq("id", visit.id).eq("doctor_id", s.doctor.id).in("status", from);
  if (action === "paid") q = q.is("paid_at", null);
  const { data, error } = await q.select("id");
  if (error) return bad("Couldn't save. Try again.", 500);
  if (!data?.length) return bad("Someone already changed this patient. The list is up to date now.", 409);
  return NextResponse.json({ ok: true });
}
