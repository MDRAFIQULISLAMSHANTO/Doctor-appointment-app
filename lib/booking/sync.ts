// Work a device saved while it was offline, sent when the internet is back,
// and the ordinary changes of the desk and the doctor: each carries its own
// number, so a lost answer never turns into a second visit or payment.
import "server-only";
import { changeVisit } from "@/lib/doctor/changeVisit";
import { saveRx } from "@/lib/doctor/saveRx";
import { profilesFor, toPatient, type DoctorCtx } from "@/lib/doctor/server";
import { CAN_WAIT, type Change, type Conflict, type Held, type Notices, type Result } from "@/lib/offline/types";
import { has012, has016 } from "@/lib/schema";
import { amountOf, PAY_METHODS, realId, runAction, serviceOf, type Actor, type Done } from "./desk";
import { isIsoDate } from "./slots";

type Db = DoctorCtx["svc"];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const DAY_MS = 86_400_000;
/** A change whose first try never finished can be tried again after this. */
const GIVE_UP_MS = 60_000;
const TOO_OLD_DAYS = 3;
const OFFLINE_AFTER_MS = 100_000;
const FORGOTTEN_AFTER_MS = 3 * 3_600_000;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** What a device sent, checked; null if it isn't a change at all. */
export function readChange(x: unknown): Change | null {
  const c = x as Partial<Change> | null;
  if (!c || typeof c !== "object" || typeof c.ref !== "string" || !/^[A-Za-z0-9-]{16,64}$/.test(c.ref)) return null;
  if (c.kind !== "desk" && c.kind !== "visit" && c.kind !== "rx") return null;
  if (!c.body || typeof c.body !== "object" || Array.isArray(c.body)) return null;
  const serial = Number(c.label?.serial);
  return {
    ref: c.ref, kind: c.kind, at: str(c.at, 40), late: c.late === true, body: c.body,
    label: { name: str(c.label?.name, 80), serial: Number.isInteger(serial) && serial > 0 ? serial : null },
  };
}

/** Do it once. Sent again, it gets the first answer. Status 425 or 5xx: nothing is settled, send it again. */
export async function perform(who: Actor, c: Change): Promise<Result> {
  const db = who.ctx.svc;
  const doctorId = who.ctx.doctor.id;
  const fail = (status: number, error: string): Result => ({ ref: c.ref, ok: false, status, error });
  if (c.kind !== "desk" && !who.isDoctor) return fail(403, "Only the doctor can do this.");
  if (c.kind === "desk" && !(CAN_WAIT as readonly unknown[]).includes(c.body.action)) return fail(400, "Unknown action.");

  const a: Actor = { ...who, ref: c.ref };
  if (c.late) {
    const at = new Date(c.at).getTime();
    if (!Number.isFinite(at)) return fail(400, "Unknown action.");
    if (Date.now() - at > TOO_OLD_DAYS * DAY_MS) return fail(410, "This was saved more than 3 days ago, so it wasn't added. Check it with the doctor.");
    a.late = new Date(Math.min(at, Date.now()));
  }

  const ledger = await has016(db);
  if (ledger) {
    const { error } = await db.from("device_changes").insert({ doctor_id: doctorId, ref: c.ref });
    if (error && error.code !== "23505") return fail(503, "Couldn't save. Try again.");
    if (error) {
      const { data: seen } = await db.from("device_changes").select("result, created_at").eq("doctor_id", doctorId).eq("ref", c.ref).maybeSingle();
      if (seen?.result) return { ...(seen.result as Result), ref: c.ref };
      // Its first try is still running, or died half-way.
      const old = new Date(Date.now() - GIVE_UP_MS).toISOString();
      const { data: mine } = await db.from("device_changes").update({ created_at: new Date().toISOString() }).eq("doctor_id", doctorId).eq("ref", c.ref).is("result", null).lt("created_at", old).select("ref");
      if (!mine?.length) return fail(425, "Still saving. Try again in a minute.");
    }
  }
  let r: Done;
  try {
    r = c.kind === "rx" ? await saveRx(a, c.body) : c.kind === "visit" ? await changeVisit(a, c.body.id, c.body) : await runAction(a, c.body);
  } catch {
    r = { ok: false, error: "Couldn't save. Try again.", status: 500 };
  }
  const result: Result = r.ok ? { ...r, ref: c.ref, status: 200 } : fail(r.status, r.error);
  if (ledger) {
    if (!r.ok && r.status >= 500) await db.from("device_changes").delete().eq("doctor_id", doctorId).eq("ref", c.ref);
    else {
      // The answer is kept without the patient's details: the visit's id is enough.
      const keep = { ok: result.ok, status: result.status, error: result.error, id: result.id, serial: result.serial, conflict: result.conflict, existing: result.existing, rx_updated_at: result.rx_updated_at, remarksSaved: result.remarksSaved };
      await db.from("device_changes").update({ result: keep }).eq("doctor_id", doctorId).eq("ref", c.ref);
    }
  }
  return result;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL = /^local:[A-Za-z0-9-]{16,64}$/;
const isNew = (c: Change) => c.body.action === "walk-in" || c.body.action === "book";

const SLOT = /^(1[0-2]|0?[1-9]):[0-5]\d (AM|PM)$/;

/**
 * A removed assistant's change, cut down to the fields the doctor is shown
 * before saying yes (CheckHeld); null if it isn't well-formed.
 */
function tidy(c: Change): Change | null {
  const b = c.body;
  if (!c.late || c.kind !== "desk" || !(CAN_WAIT as readonly unknown[]).includes(b.action) || !Number.isFinite(new Date(c.at).getTime())) return null;
  const only = (body: Record<string, unknown>): Change => ({ ...c, body: { action: b.action, ...body } });
  if (!isNew(c)) {
    if (typeof b.id !== "string" || !(UUID.test(b.id) || LOCAL.test(b.id))) return null;
    if (b.action !== "paid") return only({ id: b.id });
    const amount = b.method === "free" ? 0 : amountOf(b.amount);
    return (PAY_METHODS as readonly unknown[]).includes(b.method) && amount !== null ? only({ id: b.id, method: b.method, amount }) : null;
  }
  const clean = (v: unknown, max: number) => str(v, max).replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  let who: Record<string, unknown>;
  if (b.patient_id) {
    if (typeof b.patient_id !== "string" || !UUID.test(b.patient_id)) return null;
    who = { patient_id: b.patient_id };
  } else {
    const age = b.age === undefined || b.age === null || b.age === "" ? null : Number(b.age);
    const phone = str(b.phone, 30).replace(/[^\d+]/g, "");
    if (!clean(b.name, 80) || (age !== null && !(Number.isInteger(age) && age >= 0 && age <= 130))) return null;
    who = { name: clean(b.name, 80), age: age === null ? "" : String(age), gender: ["male", "female", "other"].includes(b.gender as string) ? b.gender : "", phone, no_phone: !phone };
  }
  // A problem they didn't agree to keep isn't held either.
  const more = { ...who, service_id: str(b.service_id, 60) || undefined, problem: b.keep_health === false ? "" : clean(b.problem, 2000), keep_health: b.keep_health !== false, emergency: b.emergency === true };
  if (b.action === "walk-in") return only(more);
  return isIsoDate(b.date) && typeof b.time_slot === "string" && SLOT.test(b.time_slot) ? only({ ...more, emergency: false, date: b.date, time_slot: b.time_slot }) : null;
}

/**
 * An assistant the doctor removed while they were offline: their work waits for
 * the doctor to check it. Only work saved under that very sign-in; null if it isn't theirs.
 */
export async function holdChanges(db: Db, userId: string, owner: unknown, changes: Change[]): Promise<{ results: Result[] } | null> {
  const staffId = typeof owner === "string" && /^s:[0-9a-f-]{36}$/i.test(owner) ? owner.slice(2) : null;
  if (!staffId) return null;
  const { data: gone } = await db.from("clinic_staff").select("doctor_id, name, removed_at").eq("id", staffId).eq("user_id", userId).eq("status", "removed").maybeSingle();
  if (!gone) return null;
  const refused = (c: Change): Result => ({ ref: c.ref, ok: false, status: 403, error: "Your access to this desk has ended. Ask the doctor for a new link." });
  if (!(await has016(db)) || !gone.removed_at || Date.now() - new Date(gone.removed_at).getTime() > 7 * DAY_MS) return { results: changes.map(refused) };
  const now = Date.now();
  const late = changes.map(tidy).filter((c): c is Change => !!c);
  const { count } = await db.from("held_changes").select("id", { count: "exact", head: true }).eq("doctor_id", gone.doctor_id).is("resolved_at", null);
  if (!late.length || (count ?? 0) > 300) return { results: changes.map(refused) };
  // Sent before they were removed, and only the answer got lost: already settled.
  const refs = late.map((c) => c.ref);
  const [sent, made] = await Promise.all([
    db.from("device_changes").select("ref").eq("doctor_id", gone.doctor_id).in("ref", refs).not("result", "is", null),
    db.from("appointments").select("client_ref").eq("doctor_id", gone.doctor_id).in("client_ref", refs),
  ]);
  if (sent.error || made.error) return { results: changes.map((c) => ({ ref: c.ref, ok: false, status: 503 })) };
  const settled = new Set([...(sent.data as Row[]).map((r) => r.ref), ...(made.data as Row[]).map((r) => r.client_ref)]);
  const fresh = late.filter((c) => !settled.has(c.ref));
  const { error } = !fresh.length ? { error: null } : await db.from("held_changes").upsert(fresh.map((c) => {
    const at = Math.min(new Date(c.at).getTime(), now);
    return { doctor_id: gone.doctor_id, staff_name: gone.name, ref: c.ref, change: { ...c, at: new Date(at).toISOString() } };
  }), { onConflict: "doctor_id,ref", ignoreDuplicates: true });
  return { results: changes.map((c) => (!tidy(c) ? refused(c) : { ref: c.ref, ok: !error, status: error ? 503 : 200 })) };
}

/** A held row as it is shown and as it is applied: one reading for both. */
const heldChange = (h: Row) => { const c = readChange(h.change); return c && tidy(c); };

/**
 * Who a held change is really about, found the same way as when it is applied;
 * null when that can't be told, and then it can't be added either. The
 * device's own label is never trusted for someone already on the list.
 */
async function heldNames(a: Actor, rows: Row[]): Promise<Map<string, { name: string; serial: number | null } | null>> {
  const db = a.ctx.svc;
  const doctorId = a.ctx.doctor.id;
  const out = new Map<string, { name: string; serial: number | null } | null>(rows.map((h) => [h.id, null]));
  const list = rows.map((h) => ({ h, c: heldChange(h) })).filter((x): x is { h: Row; c: Change } => !!x.c);
  const added = new Map(list.filter((x) => isNew(x.c)).map((x) => [`local:${x.c.ref}`, x.c]));
  const targetOf = (c: Change) => (isNew(c) ? `local:${c.ref}` : String(c.body.id));

  const real = new Map<string, string>();
  await Promise.all([...new Set(list.map((x) => targetOf(x.c)))].map(async (id) => {
    const r = await realId(db, doctorId, id);
    if (r) real.set(id, r);
  }));
  const ids = [...new Set(real.values())];
  const { data: vs, error: e1 } = ids.length ? await db.from("appointments").select("id, serial_number, patient_id, guest_name, patients(*)").eq("doctor_id", doctorId).in("id", ids) : { data: [], error: null };
  if (e1) return out;
  const visits = new Map(((vs ?? []) as Row[]).map((v) => [v.id as string, v]));

  const asked = [...new Set([...added.values()].map((c) => c.body.patient_id).filter((x): x is string => typeof x === "string" && !!x))];
  const people = [...new Set([...asked, ...[...visits.values()].map((v) => v.patient_id as string | null)].filter((x): x is string => !!x))];
  const profiles = people.length ? await profilesFor(a.ctx, people) : new Map();
  // Only people who are already this doctor's patients.
  const known = asked.filter((id) => profiles.has(id));
  const { data: ps } = known.length ? await db.from("patients").select("*").in("id", known) : { data: [] };
  const names = new Map(((ps ?? []) as Row[]).map((p) => [p.id as string, toPatient(p, profiles.get(p.id))?.name ?? ""]));

  for (const { h, c } of list) {
    const target = targetOf(c);
    const v = visits.get(real.get(target) ?? "");
    if (v) {
      const p = toPatient(Array.isArray(v.patients) ? v.patients[0] : v.patients, profiles.get(v.patient_id));
      out.set(h.id, { name: p?.name ?? v.guest_name ?? "Patient", serial: v.serial_number ?? null });
      continue;
    }
    const n = real.has(target) ? undefined : added.get(target);
    const name = n && (n.body.patient_id ? names.get(String(n.body.patient_id)) : str(n.body.name, 80).trim());
    if (name) out.set(h.id, { name, serial: null });
  }
  return out;
}

/** This device is here and has internet. */
export async function beat(a: Actor, device: string, open: boolean) {
  const db = a.ctx.svc;
  if (!/^[A-Za-z0-9-]{16,64}$/.test(device) || !(await has016(db))) return;
  await db.from("chamber_devices").upsert({ doctor_id: a.ctx.doctor.id, device, name: a.name, is_doctor: a.isDoctor, seen_at: new Date().toISOString(), open }, { onConflict: "doctor_id,device" });
  if (Math.random() < 0.02) await db.from("chamber_devices").delete().eq("doctor_id", a.ctx.doctor.id).lt("seen_at", new Date(Date.now() - 2 * DAY_MS).toISOString());
}

/** Screens that were open and stopped answering. A closed or put-away one says so first. */
async function lostDevices(db: Db, doctorId: string) {
  const { data } = await db.from("chamber_devices").select("device, name, is_doctor, seen_at").eq("doctor_id", doctorId).eq("open", true)
    .gte("seen_at", new Date(Date.now() - FORGOTTEN_AFTER_MS).toISOString()).limit(50);
  const all = (data ?? []) as Row[];
  const lost = all.filter((d) => Date.now() - new Date(d.seen_at).getTime() > OFFLINE_AFTER_MS);
  return { all, lost };
}

/** When the chamber was last heard from, if its internet is down now (for the patient's page). */
export async function chamberSilentSince(db: Db, doctorId: string): Promise<string | null> {
  if (!(await has016(db))) return null;
  const { all, lost } = await lostDevices(db, doctorId);
  if (!all.length || lost.length < all.length) return null;
  return lost.map((d) => d.seen_at as string).sort().at(-1)!;
}

/** What needs someone's eye: two answers for one thing, held work, and devices without internet. */
export async function notices(a: Actor, device: string): Promise<Notices> {
  const db = a.ctx.svc;
  const none: Notices = { conflicts: [], held: [], offline: [] };
  if (!(await has016(db))) return none;
  let q = db.from("sync_conflicts").select("id, kind, appointment_id, first, second, appointments(serial_number, patient_id, guest_name, patients(*))").eq("doctor_id", a.ctx.doctor.id).is("resolved_at", null);
  if (!a.isDoctor) q = q.eq("kind", "payment");
  const [{ data: two }, held, { lost }] = await Promise.all([
    q.order("created_at").limit(20),
    a.isDoctor ? db.from("held_changes").select("id, staff_name, change, created_at").eq("doctor_id", a.ctx.doctor.id).is("resolved_at", null).order("created_at").limit(300) : null,
    lostDevices(db, a.ctx.doctor.id),
  ]);
  const rows = (two ?? []) as Row[];
  const visitOf = (r: Row): Row => (Array.isArray(r.appointments) ? r.appointments[0] : r.appointments) ?? {};
  const profiles = rows.length ? await profilesFor(a.ctx, rows.map((r) => visitOf(r).patient_id)) : new Map();
  const conflicts: Conflict[] = rows.map((r) => {
    const v = visitOf(r);
    const p = toPatient(Array.isArray(v.patients) ? v.patients[0] : v.patients, profiles.get(v.patient_id));
    return { id: r.id, kind: r.kind, visit: r.appointment_id, name: p?.name ?? v.guest_name ?? "Patient", serial: v.serial_number ?? null, first: r.first, second: r.second };
  });
  const waiting = (held?.data ?? []) as Row[];
  const about = waiting.length ? await heldNames(a, waiting) : null;
  return {
    conflicts,
    held: waiting.map((h): Held => {
      const c = heldChange(h);
      const label = about?.get(h.id) ?? null;
      const change: Change = { ...(c ?? { ref: h.ref, kind: "desk", at: h.created_at, late: true, body: {} }), label: label ?? { name: "", serial: null } };
      return { id: h.id, staff: h.staff_name, change, got: h.created_at, known: !!label, service: c && isNew(c) ? serviceOf(a.ctx, c.body)?.name ?? null : null };
    }),
    offline: lost.filter((d) => d.device !== device).map((d) => ({ name: d.name, since: d.seen_at, doctor: d.is_doctor })),
  };
}

/** Keep one of two payments or prescriptions. */
export async function resolveConflict(a: Actor, id: string, keep: "first" | "second"): Promise<Done> {
  const db = a.ctx.svc;
  const no = (error: string, status = 400): Done => ({ ok: false, error, status });
  if (!(await has016(db))) return no("This opens after the database update.", 503);
  const { data: c } = await db.from("sync_conflicts").select("*").eq("id", id).eq("doctor_id", a.ctx.doctor.id).is("resolved_at", null).maybeSingle();
  if (!c) return no("Someone already chose. The list is up to date now.", 409);
  // Changing a fee that was taken is the doctor's, here as everywhere else.
  if (!a.isDoctor) return no("Only the doctor can do this.", 403);
  // Taken first, so two people choosing at once can't both apply theirs.
  const { data: mine, error } = await db.from("sync_conflicts").update({ resolved_at: new Date().toISOString(), resolved_by: a.name, kept: keep }).eq("id", id).is("resolved_at", null).select("id");
  if (error) return no("Couldn't save. Try again.", 500);
  if (!mine?.length) return no("Someone already chose. The list is up to date now.", 409);
  if (keep === "first") return { ok: true };

  const undo = async (message: string, status: number) => {
    await db.from("sync_conflicts").update({ resolved_at: null, resolved_by: null, kept: null }).eq("id", id);
    return no(message, status);
  };
  const second = c.second as Row;
  if (c.kind === "prescription") {
    const r = await saveRx({ ...a, late: undefined, ref: undefined }, { ...second, appointment_id: c.appointment_id, complete: false });
    return r.ok ? { ok: true } : undo(r.error, r.status);
  }
  const first = c.first as Row;
  const { data: changed, error: notPaid } = await db.from("appointments").update({ paid_amount: second.amount, paid_method: second.method, paid_by: second.by, paid_at: second.at })
    .eq("id", c.appointment_id).eq("doctor_id", a.ctx.doctor.id).eq("paid_at", first.at).select("id, service");
  if (notPaid) return undo("Couldn't save. Try again.", 500);
  // Changed or given back since: that newer decision stands.
  if (!changed?.length) return no("Someone already changed this fee. The list is up to date now.", 409);
  await db.from("fee_changes").insert({
    doctor_id: a.ctx.doctor.id, appointment_id: c.appointment_id, from_service: changed[0].service ?? null, to_service: changed[0].service ?? null,
    from_fee: first.amount, to_fee: second.amount, reason: "other: recorded twice", changed_by: a.name,
  });
  return { ok: true };
}

/** The doctor went through a removed assistant's work: add what is right, drop the rest. */
export async function resolveHeld(a: Actor, keep: string[], drop: string[]): Promise<Done> {
  const db = a.ctx.svc;
  if (!a.isDoctor) return { ok: false, error: "Only the doctor can do this.", status: 403 };
  if (!(await has012(db)) || !(await has016(db))) return { ok: false, error: "This opens after the database update.", status: 503 };
  const wanted = new Set(keep);
  const { data, error } = await db.from("held_changes").select("*").eq("doctor_id", a.ctx.doctor.id).is("resolved_at", null).in("id", [...keep, ...drop]).order("created_at");
  if (error) return { ok: false, error: "Couldn't save. Try again.", status: 500 };
  const problems: { name: string; error: string }[] = [];
  let added = 0;
  const about = await heldNames(a, (data ?? []) as Row[]);
  const rows = ((data ?? []) as Row[]).map((h) => ({ h, c: heldChange(h) })).sort((x, y) => (x.c?.at ?? "").localeCompare(y.c?.at ?? ""));
  for (const { h, c } of rows) {
    const yes = wanted.has(h.id) && !!c;
    if (yes && !about.get(h.id)) { problems.push({ name: "", error: "That booking wasn't found." }); continue; }
    if (yes) {
      const r = await perform({ ctx: a.ctx, name: h.staff_name, isDoctor: false }, { ...c, late: true });
      if (!r.ok && (r.status >= 500 || r.status === 425)) { problems.push({ name: about.get(h.id)?.name ?? "", error: r.error ?? "" }); continue; }
      if (r.ok) added++;
      else problems.push({ name: about.get(h.id)?.name ?? "", error: r.error ?? "" });
    }
    await db.from("held_changes").update({ resolved_at: new Date().toISOString(), kept: yes }).eq("id", h.id);
  }
  return { ok: true, added, problems };
}
