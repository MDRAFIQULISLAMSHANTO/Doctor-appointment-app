// GET  → this doctor's AI providers (keys shown only as "…a1B2").
// PUT  → save them. A blank key keeps the saved one; clear_key removes it.
import { NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { DEFAULT_BASE_URL, isProvider } from "@/lib/ai/models";
import { safeBaseUrl } from "@/lib/ai/providers";
import { seal } from "@/lib/ai/secret";
import { loadAiRow, viewOfRow, type AiRow } from "@/lib/ai/settings";

export async function GET() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { ready, row } = await loadAiRow(ctx);
  return NextResponse.json({ ready, settings: viewOfRow(row), configured: !!(row?.enabled && row.main_provider && row.main_key) });
}

type SlotIn = { provider?: unknown; model?: unknown; base_url?: unknown; key?: unknown; clear_key?: unknown } | null | undefined;

function readSlot(input: SlotIn, saved: { provider: string | null; base_url: string | null; key: string | null }, label: string) {
  if (!input || input.provider === null || input.provider === "") return { ok: true as const, value: { provider: null, model: null, base_url: null, key: null } };
  if (!isProvider(input.provider)) return { ok: false as const, error: `${label}: pick a provider.` };
  const model = typeof input.model === "string" ? input.model.trim().slice(0, 120) : "";
  if (!model) return { ok: false as const, error: `${label}: enter a model name.` };
  let base_url: string | null = null;
  if (input.provider === "openai") {
    base_url = safeBaseUrl(typeof input.base_url === "string" && input.base_url.trim() ? input.base_url : DEFAULT_BASE_URL);
    if (!base_url) return { ok: false as const, error: `${label}: choose a service from the list.` };
  }
  const typed = typeof input.key === "string" ? input.key.trim() : "";
  if (typed.length > 400) return { ok: false as const, error: `${label}: that key is too long.` };
  // A saved key only carries over while the provider and service stay the
  // same, so a key can never be sent somewhere it wasn't entered for.
  const keep = !input.clear_key && saved.provider === input.provider && (saved.base_url ?? null) === base_url ? saved.key : null;
  const key = typed ? seal(typed) : keep;
  if (!key) return { ok: false as const, error: `${label}: paste the API key.` };
  return { ok: true as const, value: { provider: input.provider, model, base_url, key } };
}

export async function PUT(req: Request) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const { ready, row } = await loadAiRow(ctx);
  if (!ready) return bad("Run database update 011 first (see docs/SETUP.md).", 409);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("Nothing to save.");

  const main = readSlot(body.main, { provider: row?.main_provider ?? null, base_url: row?.main_base_url ?? null, key: row?.main_key ?? null }, "Main");
  if (!main.ok) return bad(main.error);
  const fallback = readSlot(body.fallback, { provider: row?.fallback_provider ?? null, base_url: row?.fallback_base_url ?? null, key: row?.fallback_key ?? null }, "Fallback");
  if (!fallback.ok) return bad(fallback.error);

  const next: AiRow = {
    doctor_id: ctx.doctor.id,
    enabled: body.enabled !== false,
    main_provider: main.value.provider,
    main_model: main.value.model,
    main_base_url: main.value.base_url,
    main_key: main.value.key,
    fallback_provider: fallback.value.provider,
    fallback_model: fallback.value.model,
    fallback_base_url: fallback.value.base_url,
    fallback_key: fallback.value.key,
  };
  const { error } = await ctx.svc.from("doctor_ai_settings").upsert({ ...next, updated_at: new Date().toISOString() }, { onConflict: "doctor_id" });
  if (error) return bad("Couldn't save the AI settings.", 500);
  return NextResponse.json({ settings: viewOfRow(next), configured: !!(next.enabled && next.main_provider && next.main_key) });
}
