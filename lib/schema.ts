// Are migrations 012, 014 and 016 in the database yet? Until they are, the app
// keeps working the old way and leaves out what needs the new tables and
// columns. A yes is remembered for the life of the server; a no is checked
// again after 15 s. Everyone asking during a check waits for its answer.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;
type Check = PromiseLike<{ error: unknown }>;

function probe(checks: (db: Db) => Check[]) {
  let answer: Promise<boolean> | null = null;
  let asked = 0;
  return (db: Db): Promise<boolean> => {
    if (answer && Date.now() - asked < 15_000) return answer;
    asked = Date.now();
    const mine: Promise<boolean> = Promise.all(checks(db)).then((all) => all.every((c) => !c.error), () => false).then((yes) => {
      if (yes) asked = Infinity;
      return yes;
    });
    answer = mine;
    return mine;
  };
}

export const has012 = probe((db) => [
  db.from("plan_payments").select("id").limit(1),
  db.from("clinic_staff").select("id").limit(1),
  db.from("appointments").select("session, manage_token, paid_method, video_room").limit(1),
  db.from("doctors").select("fees, published, plan_until").limit(1),
]);

/** Migration 014: the patient's own health details, message language, moved-from day. */
export const has014 = probe((db) => [
  db.from("patient_health").select("patient_id").limit(1),
  db.from("patients").select("sms_language, health_consent_at, phone_changed_at").limit(1),
  db.from("doctor_patients").select("shares_health").limit(1),
  db.from("appointments").select("moved_from, hidden_by_patient").limit(1),
]);

/** Migration 016: video visits, codes by SMS, working offline. */
export const has016 = probe((db) => [
  has012(db).then((yes) => ({ error: yes ? null : true })),
  db.from("video_calls").select("appointment_id").limit(1),
  db.from("phone_codes").select("id").limit(1),
  db.from("sync_conflicts").select("id").limit(1),
  db.from("held_changes").select("id").limit(1),
  db.from("chamber_devices").select("device").limit(1),
  db.from("device_changes").select("ref").limit(1),
  db.from("appointments").select("reminded_for").limit(1),
]);
