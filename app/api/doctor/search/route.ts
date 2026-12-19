import { NextRequest, NextResponse } from "next/server";
import { getDoctor, linkedPatients, unauthorised } from "@/lib/doctor/server";

// GET /api/doctor/search?q=… → this doctor's own patients matching Patient ID
// (or a scanned barcode), phone or name. Patients of other doctors are never
// returned: a new patient is added with "New visit" using their phone.
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const raw = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (raw.length < 2) return NextResponse.json({ patients: [] });

  const code = raw.toUpperCase().replace(/\s/g, "");
  const patients = (await linkedPatients(ctx, raw, 12)).map((r) => ({ ...r.patient, linked: true }));
  // An exact Patient ID (what a barcode scanner types) goes first.
  patients.sort((a, b) => Number(b.patient_code === code) - Number(a.patient_code === code));
  return NextResponse.json({ patients: patients.slice(0, 10) });
}
