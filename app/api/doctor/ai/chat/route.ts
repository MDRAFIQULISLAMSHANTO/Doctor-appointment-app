// POST { messages: [{ role, content }], context? } → the assistant's reply.
// context is the open patient's clinical details (no name, phone or ID).
import { NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { askWithFallback, AiError, type Turn } from "@/lib/ai/providers";
import { chatPrompt, clinicalContext } from "@/lib/ai/clinical";
import { configsOf, loadAiRow } from "@/lib/ai/settings";

export const maxDuration = 120;

export async function POST(req: Request) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  const messages: Turn[] = (Array.isArray(body?.messages) ? body.messages : [])
    .slice(-20)
    .filter((m: unknown): m is Turn => {
      const t = m as Turn;
      return (t?.role === "user" || t?.role === "assistant") && typeof t.content === "string" && !!t.content.trim();
    })
    .map((m: Turn) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") return bad("Type a question.");

  const { ready, row } = await loadAiRow(ctx);
  const cfgs = configsOf(row);
  if (!ready || !cfgs.main) return bad("Set up the AI assistant in Settings first.", 409);

  const patient = body?.context ? `\n\nPatient open right now:\n${clinicalContext(body.context)}` : "";
  try {
    const { text, used } = await askWithFallback(cfgs, {
      system: chatPrompt(ctx.doctor.name, ctx.doctor.specialty) + patient,
      messages,
      maxTokens: 8_000,
    });
    return NextResponse.json({ reply: text.slice(0, 8000), used });
  } catch (e) {
    return bad(e instanceof AiError ? e.message : "The AI couldn't answer.", 502);
  }
}
