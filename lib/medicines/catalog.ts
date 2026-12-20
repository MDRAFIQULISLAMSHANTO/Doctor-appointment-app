// Bangladesh medicine list: CSV import and search. Server-only.
// The source is whatever CSV the owner points MEDICINES_CSV_URL at (check its
// licence first). Columns are matched by name, so common layouts work:
//   brand name | generic | strength | dosage form | manufacturer
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createServiceClient>;

export type CatalogMedicine = { brand: string; generic: string | null; strength: string | null; form: string | null; company: string | null };

/** RFC 4180 CSV: quoted fields, "" escapes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

const COLUMNS: Record<keyof CatalogMedicine, string[]> = {
  brand: ["brand name", "brand", "brand_name", "trade name", "name"],
  generic: ["generic", "generic name", "generic_name"],
  strength: ["strength"],
  form: ["dosage form", "dosage_form", "form", "type"],
  company: ["manufacturer", "company", "manufacturer name", "company name"],
};

const clean = (v: string | undefined) => {
  const t = (v ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, 200) : null;
};

/** Rows of a CSV (first row = headers) → medicines. Rows without a brand are skipped. */
export function toMedicines(rows: string[][]): CatalogMedicine[] {
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const at = (names: string[]) => header.findIndex((h) => names.includes(h));
  const idx = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, at(names)])) as Record<keyof CatalogMedicine, number>;
  if (idx.brand < 0) throw new Error(`No brand column. Found: ${rows[0].join(", ")}`);
  const out: CatalogMedicine[] = [];
  for (const r of rows.slice(1)) {
    const brand = clean(r[idx.brand]);
    if (!brand) continue;
    const get = (k: keyof CatalogMedicine) => (idx[k] >= 0 ? clean(r[idx[k]]) : null);
    out.push({ brand, generic: get("generic"), strength: get("strength"), form: get("form"), company: get("company") });
  }
  return out;
}

const keyOf = (m: CatalogMedicine) => [m.brand, m.strength, m.form, m.company].map((v) => (v ?? "").toLowerCase()).join("|");

/** Upsert the list; products missing from this import are marked inactive. */
export async function importMedicines(svc: Svc, meds: CatalogMedicine[]) {
  const started = new Date().toISOString();
  const unique = new Map<string, CatalogMedicine>();
  for (const m of meds) unique.set(keyOf(m), m);
  const rows = [...unique.entries()].map(([key, m]) => ({ key, ...m, active: true, updated_at: started }));
  let saved = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await svc.from("medicines").upsert(rows.slice(i, i + 500), { onConflict: "key" });
    if (error) throw new Error(`Saving rows ${i + 1}–${i + 500}: ${error.message}`);
    saved += Math.min(500, rows.length - i);
  }
  // Only retire old rows when the new list looks complete (guards a broken file).
  let retired = 0;
  if (saved >= 500) {
    const { count } = await svc.from("medicines").update({ active: false }, { count: "exact" }).lt("updated_at", started).eq("active", true);
    retired = count ?? 0;
  }
  return { saved, retired };
}

const FORM_SHORT: [RegExp, string][] = [
  [/^tab/i, "Tab."],
  [/^cap/i, "Cap."],
  [/syrup/i, "Syr."],
  [/suspension/i, "Susp."],
  [/inject|infusion|iv /i, "Inj."],
  [/drop/i, "Drops"],
  [/cream/i, "Cream"],
  [/ointment/i, "Oint."],
  [/gel/i, "Gel"],
  [/inhal/i, "Inh."],
  [/suppos/i, "Supp."],
  [/sachet|powder/i, "Sachet"],
];

/** "Tab. Napa" — how a medicine is written on a Bangladeshi prescription. */
export function rxName(m: Pick<CatalogMedicine, "brand" | "form">) {
  const short = m.form ? FORM_SHORT.find(([re]) => re.test(m.form!))?.[1] : undefined;
  return short ? `${short} ${m.brand}` : m.brand;
}

/** Brand or generic search: names that start with the text first. */
export async function searchCatalog(svc: Svc, q: string, limit = 12): Promise<CatalogMedicine[] | null> {
  const safe = q.replace(/[%,()*\\]/g, " ").trim();
  if (safe.length < 2) return [];
  const { data, error } = await svc
    .from("medicines")
    .select("brand, generic, strength, form, company")
    .eq("active", true)
    .or(`brand.ilike.%${safe}%,generic.ilike.%${safe}%`)
    .limit(60);
  if (error) return null; // migration 011 not run yet
  const s = safe.toLowerCase();
  const score = (m: CatalogMedicine) =>
    m.brand.toLowerCase().startsWith(s) ? 0 : (m.generic ?? "").toLowerCase().startsWith(s) ? 1 : 2;
  return ((data ?? []) as CatalogMedicine[])
    .sort((a, b) => score(a) - score(b) || a.brand.length - b.brand.length || a.brand.localeCompare(b.brand))
    .slice(0, limit);
}
