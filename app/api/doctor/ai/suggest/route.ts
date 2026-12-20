// POST { context } → diagnoses, tests, medicines, advice and warnings for the
// prescription being written. Uses the doctor's main AI provider, then the fallback.
import { NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { askWithFallback, AiError, parseJsonObject } from "@/lib/ai/providers";
import { clinicalContext, hasClinicalText, suggestionPrompt, SUGGESTION_SCHEMA, toSuggestions } from "@/lib/ai/clinical";
import { configsOf, loadAiRow } from "@/lib/ai/settings";

export const maxDuration = 120;

export async function POST(req: Request) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  if (!hasClinicalText(body?.context)) return bad("Write the complaints or a diagnosis first.");

  const { ready, row } = await loadAiRow(ctx);
  const cfgs = configsOf(row);
  if (!ready || !cfgs.main) return bad("Set up the AI assistant in Settings first.", 409);

  try {
    const { text, used } = await askWithFallback(
      cfgs,
      {
        system: suggestionPrompt(ctx.doctor.specialty),
        messages: [{ role: "user", content: `${clinicalContext(body.context)}\n\nSuggest options for this prescription.` }],
        schema: SUGGESTION_SCHEMA,
        maxTokens: 12_000,
      },
      (t) => parseJsonObject(t) !== null,
    );
    return NextResponse.json({ suggestions: toSuggestions(parseJsonObject(text)!), used });
  } catch (e) {
    return bad(e instanceof AiError ? e.message : "The AI couldn't answer.", 502);
  }
}
