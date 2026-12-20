import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { importMedicines, parseCsv, toMedicines } from "@/lib/medicines/catalog";

export const maxDuration = 300;

// GET /api/cron/medicines — refresh the Bangladesh medicine list.
// Runs monthly from vercel.json; Vercel sends "Authorization: Bearer CRON_SECRET".
// Reads the CSV at MEDICINES_CSV_URL (check the source's licence first).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  const url = process.env.MEDICINES_CSV_URL;
  if (!url) return NextResponse.json({ error: "Set MEDICINES_CSV_URL to the CSV to import." }, { status: 400 });

  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!res?.ok) return NextResponse.json({ error: `Couldn't download the list (${res?.status ?? "network error"}).` }, { status: 502 });

  try {
    const meds = toMedicines(parseCsv(await res.text()));
    if (meds.length < 50) return NextResponse.json({ error: `Only ${meds.length} medicines found; nothing changed.` }, { status: 422 });
    const result = await importMedicines(createServiceClient(), meds);
    return NextResponse.json({ ok: true, read: meds.length, ...result });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Import failed." }, { status: 500 });
  }
}
