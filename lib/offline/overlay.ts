// Saved changes shown on top of the last list, so the screen reads as if they
// had been sent.
import type { Patient, Prescription, Visit } from "@/lib/doctor/types";
import { clinicNow, minutesToLabel } from "@/lib/booking/slots";
import type { Saved } from "./store";

type Row = { id: string; status: string };
/** What a change does to the visit it is about. */
function effect(c: Saved): Record<string, unknown> | null {
  if (c.kind === "rx") return c.body.complete === false ? { has_rx: true } : { has_rx: true, status: "checked-out" };
  const status = c.kind === "visit" && typeof c.body.status === "string" ? c.body.status : null;
  if (status) return { status, ...(status === "in-consultation" ? { called_at: c.at } : {}) };
  switch (c.body.action) {
    case "check-in": case "back-to-waiting": case "undo-left-early": return { status: "checked-in" };
    case "undo-check-in": case "undo-no-show": return { status: "scheduled" };
    case "no-show": return { status: "no-show" };
    case "left-early": return { status: "left-early", called_at: null };
    case "call": return { called_at: c.at };
    case "uncall": return { called_at: null };
    case "emergency": return { emergency: true };
    case "not-emergency": return { emergency: false };
    case "paid": return { paid_amount: c.body.method === "free" ? 0 : Number(c.body.amount), paid_method: c.body.method };
    default: return null;
  }
}
const visitOf = (c: Saved) => String(c.body.id ?? c.body.appointment_id ?? "");
export const isWalkIn = (c: Saved) => c.body.action === "walk-in";
export const isRequest = (c: Saved) => c.body.action === "book";

export function overlay<T extends Row>(rows: T[], queue: Saved[], walkIn: (c: Saved) => T | null): (T & { unsynced?: boolean })[] {
  if (!queue.length) return rows;
  const out: (T & { unsynced?: boolean })[] = [...rows];
  for (const c of queue) {
    if (isWalkIn(c)) {
      const made = walkIn(c);
      if (made) out.push({ ...made, unsynced: true });
      continue;
    }
    const i = out.findIndex((r) => r.id === visitOf(c));
    const e = i < 0 ? null : effect(c);
    if (e) out[i] = { ...out[i], ...e, unsynced: true };
  }
  return out;
}

const timeOf = (c: Saved) => minutesToLabel(clinicNow(new Date(c.at)).minutes);
export const dayOf = (c: Saved) => clinicNow(new Date(c.at)).date;
const ageOf = (v: unknown) => { const n = Number.parseInt(String(v ?? ""), 10); return n >= 0 && n <= 130 ? n : null; };

type Fee = { id: string; name: string; fee: number | null };
const service = (c: Saved, fees: Fee[]) => fees.find((f) => f.id === c.body.service_id) ?? fees[0] ?? null;

/** What a walk-in looks like on either list before the server has it. */
export function walkInRow(c: Saved, fees: Fee[]) {
  const s = service(c, fees);
  return {
    id: `local:${c.ref}`, date: dayOf(c), serial: c.label.serial ?? null, session: c.label.session ?? 1, time: timeOf(c), status: "checked-in",
    emergency: c.body.emergency === true, fee: s?.fee ?? null, service: s?.name ?? null, name: c.label.name,
    phone: typeof c.body.phone === "string" ? c.body.phone : null, age: ageOf(c.body.age), gender: typeof c.body.gender === "string" ? c.body.gender : null,
  };
}

export function walkInVisit(c: Saved, fees: Fee[], known?: Patient | null): Visit {
  const r = walkInRow(c, fees);
  return {
    id: r.id, date: r.date, time_slot: r.time, serial_number: r.serial, status: "checked-in", service: r.service ?? "", visit_type: "in-person", fee: r.fee,
    problem_text: typeof c.body.problem === "string" ? c.body.problem || null : null, notes: null, created_at: c.at, checked_in_at: c.at, session: r.session, emergency: r.emergency,
    called_at: null, paid_amount: null, paid_method: null, walk_in: true,
    patient: known ?? { id: typeof c.body.patient_id === "string" ? c.body.patient_id : "", patient_code: null, name: r.name, phone: r.phone ?? "", age: r.age, gender: r.gender as Patient["gender"] },
  };
}

/** Prescriptions still on this device, as the patient's history will show them. */
export function overlayRx(list: Prescription[], queue: Saved[], visitId: string | null): Prescription[] {
  const c = visitId ? queue.find((q) => q.kind === "rx" && q.body.appointment_id === visitId) : undefined;
  if (!c) return list;
  const b = c.body as unknown as Prescription & { fee: unknown };
  const fee = Number.parseInt(String(b.fee ?? ""), 10);
  const before = list.find((r) => r.appointment_id === visitId);
  const made: Prescription = {
    ...b, id: before?.id ?? `local:${c.ref}`, appointment_id: visitId!, patient_id: before?.patient_id ?? null, fee: Number.isFinite(fee) ? fee : null,
    created_at: before?.created_at ?? c.at, updated_at: before?.updated_at ?? null,
  };
  return before ? list.map((r) => (r === before ? made : r)) : [made, ...list];
}
