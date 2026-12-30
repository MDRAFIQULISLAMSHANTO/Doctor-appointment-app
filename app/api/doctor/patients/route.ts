import { NextRequest, NextResponse } from "next/server";
import { getDoctor, linkedPatients, unauthorised } from "@/lib/doctor/server";

// GET /api/doctor/patients?q=… → this doctor's patients with their visit
// count and last visit, most recent first (up to 300).
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const raw = (req.nextUrl.searchParams.get("q") ?? "").trim();

  const links = await linkedPatients(ctx, raw, 1000);

  // Visit count and last visit per patient from this doctor's appointments.
  const { data: apts } = await ctx.svc
    .from("appointments")
    .select("patient_id, date, status")
    .eq("doctor_id", ctx.doctor.id)
    .not("patient_id", "is", null)
    .order("date", { ascending: false })
    .limit(5000);
  const stats = new Map<string, { visits: number; missed: number; last: string | null }>();
  for (const a of (apts ?? []) as { patient_id: string; date: string; status: string }[]) {
    const s = stats.get(a.patient_id) ?? { visits: 0, missed: 0, last: null };
    if (a.status === "checked-out") {
      s.visits++;
      if (!s.last) s.last = a.date;
    }
    if (a.status === "no-show") s.missed++;
    stats.set(a.patient_id, s);
  }

  const patients = links
    .map(({ patient: p, first_visit }) => {
      const s = stats.get(p.id);
      return { ...p, first_visit, visits: s?.visits ?? 0, missed: s?.missed ?? 0, last_visit: s?.last ?? null };
    })
    .sort((a, b) => (b.last_visit ?? b.first_visit ?? "").localeCompare(a.last_visit ?? a.first_visit ?? ""))
    .slice(0, 300);

  return NextResponse.json({ patients });
}
