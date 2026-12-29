// The doctor's assistants.
// GET    /api/doctor/team                       — who runs the desk, and open invites
// POST   /api/doctor/team { name, phone }       — invite someone; returns the link once
// PATCH  /api/doctor/team { id }                — a fresh link (lost it, or forgot the password)
// DELETE /api/doctor/team?id=                   — stop someone's access straight away
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { has012 } from "@/lib/schema";
import { bdMobile, MAX_STAFF, newInvite } from "@/lib/staff";

const COLS = "id, name, phone, status, token_expires, created_at, joined_at, last_seen_at";
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

function siteOf(req: NextRequest) {
  return (process.env.SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
}

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return NextResponse.json({ full: false, staff: [] });
  const { data } = await ctx.svc.from("clinic_staff").select(COLS).eq("doctor_id", ctx.doctor.id).neq("status", "removed").order("created_at");
  return NextResponse.json({ full: true, staff: data ?? [] });
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("Assistants open after the database update.", 503);
  const body = await req.json().catch(() => null) as { name?: unknown; phone?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 60) : "";
  const phone = bdMobile(body?.phone);
  if (!name) return bad("Enter your assistant's name.");
  if (!phone) return bad("Enter their mobile number, like 01XXXXXXXXX.");

  const { data: current } = await ctx.svc.from("clinic_staff").select("id, phone").eq("doctor_id", ctx.doctor.id).neq("status", "removed");
  if (((current ?? []) as { phone: string }[]).some((s) => s.phone === phone)) return bad("This number is already on your list. Send them a new link instead.", 409);
  if ((current ?? []).length >= MAX_STAFF) return bad(`You can have up to ${MAX_STAFF} assistants. Remove one first.`, 409);

  const inv = newInvite();
  const { data, error } = await ctx.svc.from("clinic_staff")
    .insert({ doctor_id: ctx.doctor.id, name, phone, status: "invited", token_hash: inv.token_hash, token_expires: inv.token_expires })
    .select(COLS).single();
  if (error) return bad("Couldn't save. Try again.", 500);
  return NextResponse.json({ staff: data, link: `${siteOf(req)}/join/${inv.token}` }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  if (!(await has012(ctx.svc))) return bad("Assistants open after the database update.", 503);
  const body = await req.json().catch(() => null) as { id?: unknown } | null;
  if (!isId(body?.id)) return bad("Choose an assistant.");
  const inv = newInvite();
  const { data, error } = await ctx.svc.from("clinic_staff")
    .update({ token_hash: inv.token_hash, token_expires: inv.token_expires })
    .eq("id", body.id).eq("doctor_id", ctx.doctor.id).neq("status", "removed").select(COLS);
  if (error) return bad("Couldn't make a new link. Try again.", 500);
  if (!data?.length) return bad("That assistant wasn't found.", 404);
  return NextResponse.json({ staff: data[0], link: `${siteOf(req)}/join/${inv.token}` });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const id = req.nextUrl.searchParams.get("id");
  if (!isId(id)) return bad("Choose an assistant.");
  const { data, error } = await ctx.svc.from("clinic_staff")
    .update({ status: "removed", removed_at: new Date().toISOString(), token_hash: null, token_expires: null })
    .eq("id", id).eq("doctor_id", ctx.doctor.id).neq("status", "removed").select("id");
  if (error) return bad("Couldn't remove. Try again.", 500);
  if (!data?.length) return bad("That assistant wasn't found.", 404);
  return NextResponse.json({ ok: true });
}
