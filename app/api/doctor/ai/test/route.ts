// POST { which: "main" | "fallback" } → sends a one-word test to the saved provider.
import { NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { ask, AiError } from "@/lib/ai/providers";
import { configsOf, loadAiRow } from "@/lib/ai/settings";

export const maxDuration = 60;

export async function POST(req: Request) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  const which = body?.which === "fallback" ? "fallback" : "main";
  const { ready, row } = await loadAiRow(ctx);
  if (!ready) return bad("Run database update 011 first.", 409);
  const cfg = configsOf(row ? { ...row, enabled: true } : null)[which];
  if (!cfg) return bad("Save this provider with its key first.");
  const started = Date.now();
  try {
    await ask(cfg, { system: "You are a connection test.", messages: [{ role: "user", content: "Reply with the single word OK." }], maxTokens: 2000, timeoutMs: 40_000 });
    return NextResponse.json({ ok: true, ms: Date.now() - started });
  } catch (e) {
    return bad(e instanceof AiError ? e.message : "The test failed.", 502);
  }
}
