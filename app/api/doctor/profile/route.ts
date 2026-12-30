import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { CURRENCIES } from "@/lib/currency";

const TEXT_FIELDS = { name: 120, specialty: 160, phone: 30, hospital: 160, address: 240, city: 80, bio: 2000 } as const;

// PATCH /api/doctor/profile  body: any of name, specialty, phone, hospital, address, city, bio, currency
// Only these fields can change here; plan, slug and features stay with the super admin.
export async function PATCH(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));

  const patch: Record<string, string | null> = {};
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (typeof body[key] === "string") patch[key] = body[key].trim().slice(0, max) || null;
  }
  if (patch.name === null) return bad("Your name can't be empty.");
  if (patch.specialty === null) return bad("Your specialty can't be empty.");
  if (typeof body.currency === "string" && CURRENCIES.some((c) => c.code === body.currency)) patch.currency = body.currency;
  if (body.sms_language === "en" || body.sms_language === "bn") {
    if (!(await has012(ctx.svc))) return bad("This opens after the database update.", 503);
    patch.sms_language = body.sms_language;
  }
  if (Object.keys(patch).length === 0) return bad("Nothing to change.");

  const { data, error } = await ctx.svc.from("doctors").update(patch).eq("id", ctx.doctor.id).select("id, name, specialty, phone, hospital, address, city, bio, currency").single();
  if (error) return bad(error.message, 500);
  return NextResponse.json({ doctor: data });
}
