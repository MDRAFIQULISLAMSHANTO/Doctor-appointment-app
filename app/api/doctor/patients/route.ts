import { NextRequest, NextResponse } from "next/server";
import { getDoctor, toPatient, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";

// GET /api/doctor/patients?q=… → this doctor's patients with their visit
// count and last visit, most recent first (up to 300).
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const raw = (req.nextUrl.searchParams.get("q") ?? "").trim();

  let q = ctx.svc.from("doctor_patients").select(`first_visit, patients!inner(${PATIENT_COLS})`).eq("doctor_id", ctx.doctor.id);
  if (raw.length >= 2) {
    const safe = raw.replace(/[%,()*\\]/g, " ").trim();
    const digits = raw.replace(/\D/g, "");
    const ors = [`name.ilike.%${safe}%`, `patient_code.ilike.%${safe}%`];
    if (digits.length >= 4) ors.push(`phone.ilike.%${digits}%`);
    q = q.or(ors.join(","), { referencedTable: "patients" });
  }
  const { data: links } = await q.limit(1000);

  // Visit count and last visit per patient from this doctor's appointments.
  const { data: apts } = await ctx.svc
    .from("appointments")
    .select("patient_id, date, status")
    .eq("doctor_id", ctx.doctor.id)
    .not("patient_id", "is", null)
    .order("date", { ascending: false })
    .limit(5000);
  const stats = new Map<string, { visits: number; last: string | null }>();
  for (const a of (apts ?? []) as { patient_id: string; date: string; status: string }[]) {
    const s = stats.get(a.patient_id) ?? { visits: 0, last: null };
    if (a.status === "checked-out") {
      s.visits++;
      if (!s.last) s.last = a.date;
    }
    stats.set(a.patient_id, s);
  }

  const patients = ((links ?? []) as { first_visit: string | null; patients: unknown }[])
    .map((l) => {
      const p = toPatient((Array.isArray(l.patients) ? l.patients[0] : l.patients) as Parameters<typeof toPatient>[0])!;
      const s = stats.get(p.id);
      return { ...p, first_visit: l.first_visit, visits: s?.visits ?? 0, last_visit: s?.last ?? null };
    })
    .sort((a, b) => (b.last_visit ?? b.first_visit ?? "").localeCompare(a.last_visit ?? a.first_visit ?? ""))
    .slice(0, 300);

  return NextResponse.json({ patients });
}
