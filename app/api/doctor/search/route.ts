import { NextRequest, NextResponse } from "next/server";
import { getDoctor, toPatient, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
import type { Patient } from "@/lib/doctor/types";

// GET /api/doctor/search?q=… → this doctor's own patients matching Patient ID
// (or a scanned barcode), phone or name. Patients of other doctors are never
// returned: a new patient is added with "New visit" using their phone.
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const raw = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (raw.length < 2) return NextResponse.json({ patients: [] });

  const code = raw.toUpperCase().replace(/\s/g, "");
  const safe = raw.replace(/[%,()*\\]/g, " ").trim();
  const digits = raw.replace(/\D/g, "");
  const ors = [`name.ilike.%${safe}%`, `patient_code.ilike.%${safe}%`];
  if (digits.length >= 4) ors.push(`phone.ilike.%${digits}%`);
  const { data: rows } = await ctx.svc
    .from("doctor_patients")
    .select(`patients!inner(${PATIENT_COLS})`)
    .eq("doctor_id", ctx.doctor.id)
    .or(ors.join(","), { referencedTable: "patients" })
    .limit(12);

  const patients: (Patient & { linked: boolean })[] = [];
  for (const r of (rows ?? []) as { patients: unknown }[]) {
    const p = toPatient((Array.isArray(r.patients) ? r.patients[0] : r.patients) as Parameters<typeof toPatient>[0]);
    if (p) patients.push({ ...p, linked: true });
  }
  // An exact Patient ID (what a barcode scanner types) goes first.
  patients.sort((a, b) => Number(b.patient_code === code) - Number(a.patient_code === code));
  return NextResponse.json({ patients: patients.slice(0, 10) });
}
