// Services and fees, as the doctor names them ("New patient ৳800",
// "Follow-up within 30 days ৳500", "Showing reports, free").
export type Fee = { id: string; name: string; fee: number | null; follow_up_days?: number | null };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "service";

/** The doctor's fees; older pages only had service names, shown without a price. */
export function feesOf(d: { fees?: unknown; services?: unknown }): Fee[] {
  if (Array.isArray(d.fees) && d.fees.length) {
    return (d.fees as Record<string, unknown>[])
      .filter((f) => typeof f?.name === "string" && (f.name as string).trim())
      .map((f, i) => ({
        id: typeof f.id === "string" && f.id ? f.id : `${slug(f.name as string)}-${i}`,
        name: (f.name as string).trim(),
        fee: Number.isFinite(Number(f.fee)) && f.fee !== null && f.fee !== "" ? Math.max(0, Math.round(Number(f.fee))) : null,
        follow_up_days: Number(f.follow_up_days) > 0 ? Math.round(Number(f.follow_up_days)) : null,
      }));
  }
  const names = Array.isArray(d.services) ? (d.services as unknown[]).filter((s): s is string => typeof s === "string" && !!s.trim()) : [];
  return names.map((n, i) => ({ id: `${slug(n)}-${i}`, name: n.trim(), fee: null, follow_up_days: null }));
}

/** Clean what the doctor typed before saving it. */
export function cleanFees(raw: unknown): Fee[] {
  if (!Array.isArray(raw)) return [];
  const out: Fee[] = [];
  for (const [i, f] of (raw as Record<string, unknown>[]).entries()) {
    const name = typeof f?.name === "string" ? f.name.trim().slice(0, 80) : "";
    if (!name) continue;
    const fee = f.fee === "" || f.fee === null || f.fee === undefined ? NaN : Number(f.fee);
    const days = Number(f.follow_up_days);
    out.push({
      id: typeof f.id === "string" && /^[a-z0-9-]{1,60}$/.test(f.id) ? f.id : `${slug(name)}-${i}`,
      name,
      fee: Number.isFinite(fee) && fee >= 0 ? Math.min(1_000_000, Math.round(fee)) : null,
      follow_up_days: Number.isFinite(days) && days > 0 ? Math.min(365, Math.round(days)) : null,
    });
  }
  return out.slice(0, 20);
}

/** The follow-up service, if the doctor has one with a time limit. */
export const followUpFee = (fees: Fee[]) => fees.find((f) => f.follow_up_days);
