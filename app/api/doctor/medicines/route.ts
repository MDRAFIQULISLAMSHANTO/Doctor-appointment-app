import { NextRequest, NextResponse } from "next/server";
import { getDoctor, unauthorised } from "@/lib/doctor/server";
import { normaliseMedicines, type Medicine } from "@/lib/doctor/types";
import { COMMON_MEDICINES } from "@/lib/medicines";
import { rxName, searchCatalog } from "@/lib/medicines/catalog";

// GET /api/doctor/medicines?q=…
// The doctor's own medicines first (with the strength, dose and duration they
// usually write, so one tap fills the whole row), then the Bangladesh medicine
// list (brand, generic, strength, company), else the short built-in list.
export async function GET(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();

  const { data } = await ctx.svc.from("prescriptions").select("medicines").eq("doctor_id", ctx.doctor.id).order("created_at", { ascending: false }).limit(400);
  const usage = new Map<string, { med: Medicine; count: number }>();
  for (const r of (data ?? []) as { medicines: unknown }[]) {
    for (const m of normaliseMedicines(r.medicines)) {
      const key = `${m.name.toLowerCase()}|${m.dosage.toLowerCase()}`;
      const hit = usage.get(key);
      if (hit) hit.count++;
      else usage.set(key, { med: m, count: 1 });
    }
  }
  const mine = [...usage.values()]
    .filter((u) => !q || u.med.name.toLowerCase().includes(q))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((u) => ({ ...u.med, source: "yours" as const, uses: u.count }));

  const taken = new Set(mine.map((m) => `${m.name.toLowerCase()}|${m.dosage.toLowerCase()}`));
  const room = 12 - Math.min(mine.length, 6);

  // The full list, once migration 011 has run and it has been imported.
  const catalog = q.length >= 2 ? await searchCatalog(ctx.svc, q, room + 4) : [];
  if (catalog && catalog.length) {
    const listed = catalog
      .map((c) => ({
        name: rxName(c),
        dosage: c.strength ?? "",
        frequency: "",
        duration: "",
        instructions: "",
        source: "catalog" as const,
        generic: c.generic,
        company: c.company,
      }))
      .filter((m) => !taken.has(`${m.name.toLowerCase()}|${m.dosage.toLowerCase()}`))
      .slice(0, room);
    return NextResponse.json({ medicines: [...mine, ...listed] });
  }

  const names = new Set(mine.map((m) => m.name.toLowerCase()));
  const common = COMMON_MEDICINES.filter((n) => (!q || n.toLowerCase().includes(q)) && !names.has(n.toLowerCase()))
    .sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)))
    .slice(0, room)
    .map((name) => ({ name, dosage: "", frequency: "", duration: "", instructions: "", source: "list" as const }));

  return NextResponse.json({ medicines: [...mine, ...common] });
}
