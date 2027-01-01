// Are migrations 012 and 014 in the database yet? Until it is, the app keeps working the
// old way and leaves out what needs the new tables and columns. A yes is
// remembered for the life of the server; a no is checked again after 15 s.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;
let ok = false;
let ok14 = false;
let last14 = 0;
let last = 0;

export async function has012(db: Db) {
  if (ok) return true;
  if (Date.now() - last < 15_000) return false;
  last = Date.now();
  const checks = await Promise.all([
    db.from("plan_payments").select("id").limit(1),
    db.from("clinic_staff").select("id").limit(1),
    db.from("appointments").select("session, manage_token, paid_method, video_room").limit(1),
    db.from("doctors").select("fees, published, plan_until").limit(1),
  ]);
  ok = checks.every((c) => !c.error);
  return ok;
}

/** Migration 014: the patient's own health details, message language, moved-from day. */
export async function has014(db: Db) {
  if (ok14) return true;
  if (Date.now() - last14 < 15_000) return false;
  last14 = Date.now();
  const checks = await Promise.all([
    db.from("patient_health").select("patient_id").limit(1),
    db.from("patients").select("sms_language, health_consent_at, phone_changed_at").limit(1),
    db.from("doctor_patients").select("shares_health").limit(1),
    db.from("appointments").select("moved_from, hidden_by_patient").limit(1),
  ]);
  ok14 = checks.every((c) => !c.error);
  return ok14;
}

let ok16 = false;
let last16 = 0;
/** Migration 016: video visits, codes by SMS, working offline. */
export async function has016(db: Db) {
  if (ok16) return true;
  if (Date.now() - last16 < 15_000) return false;
  last16 = Date.now();
  const checks = await Promise.all([
    has012(db).then((yes) => ({ error: yes ? null : true })),
    db.from("video_calls").select("appointment_id").limit(1),
    db.from("phone_codes").select("id").limit(1),
    db.from("sync_conflicts").select("id").limit(1),
    db.from("held_changes").select("id").limit(1),
    db.from("chamber_devices").select("device").limit(1),
    db.from("device_changes").select("ref").limit(1),
    db.from("appointments").select("reminded_for").limit(1),
  ]);
  ok16 = checks.every((c) => !c.error);
  return ok16;
}
