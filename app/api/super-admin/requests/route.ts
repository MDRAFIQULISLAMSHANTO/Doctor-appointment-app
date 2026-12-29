// GET   /api/super-admin/requests — setup calls doctors asked for, and reports about doctor pages.
// PATCH /api/super-admin/requests { kind: "call" | "report", id, status, notes? }
import { NextRequest, NextResponse } from "next/server";
import { getSuperAdmin, notAdmin } from "@/lib/admin";
import { has012 } from "@/lib/schema";

const DOC = "doctors(name, slug, phone)";

export async function GET() {
  const ctx = await getSuperAdmin();
  if (!ctx) return notAdmin();
  if (!(await has012(ctx.svc))) return NextResponse.json({ full: false, calls: [], reports: [] });
  const CALL = `id, doctor_id, phone, slot_label, slot_start, status, notes, created_at, done_at, ${DOC}`;
  const [open, past, reports] = await Promise.all([
    ctx.svc.from("setup_calls").select(CALL).eq("status", "requested").order("slot_start", { ascending: true }).limit(200),
    ctx.svc.from("setup_calls").select(CALL).neq("status", "requested").order("created_at", { ascending: false }).limit(20),
    ctx.svc.from("page_reports").select(`id, doctor_id, reason, details, contact, status, created_at, ${DOC}`)
      .eq("status", "open").order("created_at", { ascending: false }).limit(200),
  ]);
  return NextResponse.json({ full: true, calls: [...(open.data ?? []), ...(past.data ?? [])], reports: reports.data ?? [] });
}

export async function PATCH(req: NextRequest) {
  const ctx = await getSuperAdmin();
  if (!ctx) return notAdmin();
  if (!(await has012(ctx.svc))) return NextResponse.json({ error: "Run the database update first." }, { status: 503 });
  const body = await req.json().catch(() => null) as { kind?: unknown; id?: unknown; status?: unknown; notes?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) || null : null;
  if (!id) return NextResponse.json({ error: "Choose a request." }, { status: 400 });

  if (body?.kind === "call") {
    const status = body.status === "done" || body.status === "cancelled" || body.status === "requested" ? body.status : null;
    if (!status) return NextResponse.json({ error: "Choose done or cancelled." }, { status: 400 });
    const { data: row } = await ctx.svc.from("setup_calls").select("doctor_id").eq("id", id).maybeSingle();
    if (!row) return NextResponse.json({ error: "Request not found." }, { status: 404 });
    const { error } = await ctx.svc.from("setup_calls").update({ status, notes, done_at: status === "done" ? new Date().toISOString() : null }).eq("id", id);
    if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
    await ctx.svc.from("admin_actions").insert({ doctor_id: row.doctor_id, action: `setup-call-${status}`, detail: notes, by_email: ctx.user.email ?? "admin" });
    return NextResponse.json({ ok: true });
  }
  if (body?.kind === "report") {
    const status = body.status === "open" || body.status === "closed" ? body.status : null;
    if (!status) return NextResponse.json({ error: "Choose open or closed." }, { status: 400 });
    const { error } = await ctx.svc.from("page_reports").update({ status }).eq("id", id);
    if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Choose a call or a report." }, { status: 400 });
}
