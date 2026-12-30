// GET /api/patient/portal → the signed-in account's people (own record plus
// added records), their visits and their prescriptions from every doctor, the
// account holder's health details and today's place in the line.
import { NextResponse } from "next/server";
import { clinicNow } from "@/lib/booking/slots";
import { addTodaysLine, DOCTOR_COLS, DOCTOR_COLS_12, fail, getAccount, signedOut, toPortalRx, toPortalVisit, type PortalHealth } from "@/lib/patient/portal";
import { has012, has014 } from "@/lib/schema";
import { smsConfigured } from "@/lib/sms";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export async function GET() {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const ids = acc.people.map((p) => p.id);
  const today = clinicNow().date;
  const base = { today, people: acc.people, canAdd: acc.canAdd, needsProfile: !acc.me, smsOn: smsConfigured() };
  if (!ids.length) return NextResponse.json({ ...base, visits: [], prescriptions: [], health: null, smsLanguage: null });

  const [v12, v14] = await Promise.all([has012(acc.svc), has014(acc.svc)]);
  const doctor = `doctors(${v12 ? DOCTOR_COLS_12 : DOCTOR_COLS})`;
  const cols: string = [
    "id, patient_id, date, time_slot, status, serial_number, service, visit_type, fee, is_manual",
    v12 && "session, manage_token, cancelled_by, cancel_reason, called_at",
    v14 && "moved_from",
    doctor,
  ].filter(Boolean).join(", ");
  const rxCols: string = `id, patient_id, appointment_id, complaints, diagnosis, investigations, advice, notes, medicines, vitals, next_appointment_date, file_url, created_at,${v12 ? " edited_at," : ""} appointments(date), ${doctor}`;

  let q = acc.svc.from("appointments").select(cols).in("patient_id", ids);
  if (v14) q = q.eq("hidden_by_patient", false);
  const [visits, rx, own, recorded, chosen] = await Promise.all([
    q.order("date", { ascending: false }).limit(300),
    acc.svc.from("prescriptions").select(rxCols).in("patient_id", ids).order("created_at", { ascending: false }).limit(300),
    acc.me && v14 ? acc.svc.from("patient_health").select("allergies, conditions, no_conditions").eq("patient_id", acc.me.id).maybeSingle() : null,
    acc.me ? acc.svc.from("doctor_patients").select("allergies, doctors(name)").eq("patient_id", acc.me.id).not("allergies", "is", null) : null,
    acc.me && v14 ? acc.svc.from("patients").select("sms_language").eq("id", acc.me.id).maybeSingle() : null,
  ]);
  if (visits.error || rx.error) return fail("Couldn't load your records.", 500);

  const list = ((visits.data ?? []) as unknown as Row[]).map(toPortalVisit);
  if (v12) await addTodaysLine(acc.svc, list, today);

  const health: PortalHealth | null = acc.me && v14
    ? {
        allergies: own?.data?.allergies ?? null,
        conditions: own?.data?.conditions ?? null,
        no_conditions: own?.data?.no_conditions === true,
        recorded: ((recorded?.data ?? []) as Row[])
          .filter((r) => String(r.allergies ?? "").trim())
          .map((r) => ({ allergies: String(r.allergies).trim(), doctor: (Array.isArray(r.doctors) ? r.doctors[0] : r.doctors)?.name ?? "" })),
      }
    : null;

  return NextResponse.json({
    ...base,
    visits: list,
    prescriptions: ((rx.data ?? []) as unknown as Row[]).map(toPortalRx),
    health,
    smsLanguage: v14 ? chosen?.data?.sms_language ?? "" : null,
  });
}
