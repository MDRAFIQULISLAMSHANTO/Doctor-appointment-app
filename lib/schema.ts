// Is migration 012 in the database yet? Until it is, the app keeps working the
// old way and leaves out what needs the new tables and columns. A yes is
// remembered for the life of the server; a no is checked again after 15 s.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;
let ok = false;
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
