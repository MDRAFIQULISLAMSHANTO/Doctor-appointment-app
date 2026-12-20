// GET /api/patient/portal → the signed-in account's people (own record plus
// added records), their visits and their prescriptions from every doctor.
import { NextResponse } from "next/server";
import { DOCTOR_COLS, getAccount, signedOut, toPortalRx, toPortalVisit } from "@/lib/patient/portal";

export async function GET() {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const ids = acc.people.map((p) => p.id);
  if (!ids.length) return NextResponse.json({ people: [], visits: [], prescriptions: [], canAdd: acc.canAdd, needsProfile: !acc.me });

  const [visits, rx] = await Promise.all([
    acc.svc
      .from("appointments")
      .select(`id, patient_id, date, time_slot, status, serial_number, service, visit_type, doctors(${DOCTOR_COLS})`)
      .in("patient_id", ids)
      .order("date", { ascending: false })
      .limit(300),
    acc.svc
      .from("prescriptions")
      .select(`id, patient_id, appointment_id, complaints, diagnosis, investigations, advice, notes, medicines, vitals, next_appointment_date, file_url, created_at, appointments(date), doctors(${DOCTOR_COLS})`)
      .in("patient_id", ids)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  return NextResponse.json({
    people: acc.people,
    visits: (visits.data ?? []).map(toPortalVisit),
    prescriptions: (rx.data ?? []).map(toPortalRx),
    canAdd: acc.canAdd,
    needsProfile: !acc.me,
  });
}
