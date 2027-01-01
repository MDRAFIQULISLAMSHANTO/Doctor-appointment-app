// GET  /api/sync?device=…  this screen is open and online; what needs a look (two payments for one visit, …)
// POST /api/sync { device, away: true }                  this screen was closed or put away
// POST /api/sync { owner, changes: [{ ref, kind, at, late, body, label }] }  → { results } in the same order
// POST /api/sync { resolve: <id>, keep: "first"|"second" }            choose between two answers
// POST /api/sync { held: { keep: [ids], drop: [ids] } }               a removed assistant's work
import { NextRequest, NextResponse } from "next/server";
import { getActor } from "@/lib/booking/actor";
import { beat, holdChanges, notices, perform, readChange, resolveConflict, resolveHeld } from "@/lib/booking/sync";
import { bad } from "@/lib/doctor/server";
import type { Change, Result } from "@/lib/offline/types";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export const maxDuration = 60;
const AT_ONCE = 20;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const ids = (v: unknown) => (Array.isArray(v) ? v.filter(isId).slice(0, 300) : []);
const signedOut = () => NextResponse.json({ error: "Sign in again.", signedOut: true }, { status: 401 });

export async function GET(req: NextRequest) {
  const a = await getActor();
  if (!a) return signedOut();
  const device = req.nextUrl.searchParams.get("device") ?? "";
  const [n] = await Promise.all([notices(a, device), beat(a, device, true)]);
  return NextResponse.json(n);
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("Nothing to save.");
  const a = await getActor();
  const changes = (Array.isArray(body.changes) ? body.changes : []).slice(0, AT_ONCE).map(readChange);

  if (!a) {
    const { data: { user } } = await (await createClient()).auth.getUser();
    if (!user) return signedOut();
    if (!changes.length) return NextResponse.json({ error: "Your access to this desk has ended. Ask the doctor for a new link.", ended: true }, { status: 401 });
    const held = await holdChanges(createServiceClient(), user.id, body.owner, changes.filter((c): c is Change => !!c));
    return held ? NextResponse.json({ ...held, ended: true }) : signedOut();
  }
  if (body.away === true) {
    await beat(a, String(body.device ?? ""), false);
    return NextResponse.json({ ok: true });
  }
  if (body.resolve !== undefined) {
    if (!isId(body.resolve) || (body.keep !== "first" && body.keep !== "second")) return bad("Choose one.");
    const r = await resolveConflict(a, body.resolve, body.keep);
    return r.ok ? NextResponse.json(r) : bad(r.error, r.status);
  }
  if (body.held && typeof body.held === "object") {
    const h = body.held as Record<string, unknown>;
    const r = await resolveHeld(a, ids(h.keep), ids(h.drop));
    return r.ok ? NextResponse.json(r) : bad(r.error, r.status);
  }

  if (!changes.length) return bad("Nothing to save.");
  // Someone else signed in on this device since: never their work.
  if (body.owner !== a.owner) return signedOut();
  const results: Result[] = [];
  // In the order they were made: a payment can be for a walk-in saved just before it.
  for (const [i, c] of changes.entries()) {
    if (!c) { results.push({ ref: String((body.changes as { ref?: unknown }[])[i]?.ref ?? ""), ok: false, status: 400, error: "Unknown action." }); continue; }
    const r = await perform(a, c);
    results.push(r);
    if (!r.ok && (r.status >= 500 || r.status === 425)) break;
  }
  return NextResponse.json({ results });
}
