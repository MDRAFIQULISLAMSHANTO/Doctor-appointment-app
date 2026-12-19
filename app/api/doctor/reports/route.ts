import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, profilesFor, toPatient, unauthorised } from "@/lib/doctor/server";
import { normaliseMedicines } from "@/lib/doctor/types";

const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

// GET /api/doctor/reports?from=YYYY-MM-DD&to=YYYY-MM-DD&prevFrom=YYYY-MM-DD
// Raw rows for the period (and the one before it, for comparison). The page
// does the sums, so changing a filter never needs a new endpoint.
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const sp = req.nextUrl.searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  const prevFrom = sp.get("prevFrom");
  if (!isDate(from) || !isDate(to) || !isDate(prevFrom)) return bad("Pick a period.");

  const [visits, rx, links] = await Promise.all([
    ctx.svc
      .from("appointments")
      .select("id, date, time_slot, status, fee, patient_id, is_manual, guest_name, patients(id, name, phone, age, gender, patient_code)")
      .eq("doctor_id", ctx.doctor.id)
      .gte("date", prevFrom)
      .lte("date", to)
      .order("date", { ascending: false })
      .limit(5000),
    ctx.svc.from("prescriptions").select("diagnosis, medicines, created_at").eq("doctor_id", ctx.doctor.id).gte("created_at", from).lte("created_at", `${to}T23:59:59.999Z`).limit(3000),
    ctx.svc.from("doctor_patients").select("first_visit").eq("doctor_id", ctx.doctor.id).gte("first_visit", prevFrom).lte("first_visit", `${to}T23:59:59.999Z`).limit(5000),
  ]);

  type V = { id: string; date: string; time_slot: string; status: string; fee: number | null; patient_id: string | null; is_manual: boolean | null; guest_name: string | null; patients: unknown };
  const rows = (visits.data ?? []) as V[];
  const profiles = await profilesFor(ctx, rows.map((v) => v.patient_id));
  return NextResponse.json({
    visits: rows.map((v) => {
      const raw = (Array.isArray(v.patients) ? v.patients[0] : v.patients) as Parameters<typeof toPatient>[0];
      const p = toPatient(raw, v.patient_id ? profiles.get(v.patient_id) : null);
      return { id: v.id, date: v.date, time: v.time_slot, status: v.status, fee: v.fee ?? 0, walk_in: !!v.is_manual, patient_id: v.patient_id, name: p?.name ?? v.guest_name ?? "Patient", code: p?.patient_code ?? null };
    }),
    prescriptions: ((rx.data ?? []) as { diagnosis: string | null; medicines: unknown }[]).map((r) => ({ diagnosis: r.diagnosis, medicines: normaliseMedicines(r.medicines).map((m) => m.name) })),
    firstVisits: ((links.data ?? []) as { first_visit: string | null }[]).map((l) => (l.first_visit ?? "").slice(0, 10)).filter(Boolean),
  });
}
