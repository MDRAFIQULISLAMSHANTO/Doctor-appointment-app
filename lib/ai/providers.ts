// One way to ask any of the supported AI providers, plus main → fallback.
// Claude goes through the official SDK; Gemini and OpenAI-compatible services
// through their documented REST endpoints. Keys are passed in per call and
// never logged or echoed in error messages.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Provider } from "./models";

export type ProviderConfig = { provider: Provider; model: string; key: string; baseUrl?: string | null };
export type Turn = { role: "user" | "assistant"; content: string };
export type AskOptions = {
  system: string;
  messages: Turn[];
  /** Ask for JSON matching this schema (all objects closed, all fields required). */
  schema?: Record<string, unknown>;
  maxTokens?: number;
  timeoutMs?: number;
};

export class AiError extends Error {}

// Claude models that accept server-side refusal fallbacks ("default" routing).
const CLAUDE_FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

/** A base URL the server may call: https, a real host name, nothing internal. */
export function safeBaseUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.username || u.password) return null;
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) return null;
    if (/^[\d.]+$/.test(host) || host.startsWith("[")) return null; // IP literals
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function httpError(provider: string, status: number) {
  if (status === 401 || status === 403) return new AiError(`${provider} rejected the API key.`);
  if (status === 404) return new AiError(`${provider} doesn't know that model name.`);
  if (status === 429) return new AiError(`${provider} limit reached (too many requests or no credit left).`);
  if (status >= 500) return new AiError(`${provider} is having trouble right now.`);
  return new AiError(`${provider} refused the request (${status}).`);
}

async function postJson(provider: string, url: string, headers: Record<string, string>, body: unknown, timeoutMs: number) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw new AiError(`${provider} took too long to answer.`);
    throw new AiError(`Couldn't reach ${provider}.`);
  }
  if (!res.ok) throw httpError(provider, res.status);
  return res.json().catch(() => {
    throw new AiError(`${provider} sent an unreadable answer.`);
  });
}

async function askGemini(cfg: ProviderConfig, o: AskOptions, timeoutMs: number): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
  const j = await postJson(
    "Gemini",
    url,
    { "x-goog-api-key": cfg.key },
    {
      systemInstruction: { parts: [{ text: o.schema ? `${o.system}\n\nJSON schema for your answer:\n${JSON.stringify(o.schema)}` : o.system }] },
      contents: o.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: o.maxTokens ?? 4000, ...(o.schema ? { responseMimeType: "application/json" } : {}) },
    },
    timeoutMs,
  );
  const cand = j?.candidates?.[0];
  const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
  if (!text) throw new AiError(cand?.finishReason === "SAFETY" ? "Gemini declined to answer this." : "Gemini sent an empty answer.");
  return text;
}

async function askOpenAiCompatible(cfg: ProviderConfig, o: AskOptions, timeoutMs: number): Promise<string> {
  const base = safeBaseUrl(cfg.baseUrl);
  if (!base) throw new AiError("The service address must be an https:// link.");
  const system = o.schema ? `${o.system}\n\nReply with JSON only, matching this schema:\n${JSON.stringify(o.schema)}` : o.system;
  const j = await postJson(
    "The AI service",
    `${base}/chat/completions`,
    { Authorization: `Bearer ${cfg.key}` },
    { model: cfg.model, max_tokens: o.maxTokens ?? 4000, messages: [{ role: "system", content: system }, ...o.messages] },
    timeoutMs,
  );
  const text = String(j?.choices?.[0]?.message?.content ?? "").trim();
  if (!text) throw new AiError("The AI service sent an empty answer.");
  return text;
}

async function askClaude(cfg: ProviderConfig, o: AskOptions, timeoutMs: number): Promise<string> {
  const client = new Anthropic({ apiKey: cfg.key, timeout: timeoutMs, maxRetries: 1 });
  const base = {
    model: cfg.model,
    max_tokens: o.maxTokens ?? 16000,
    system: o.system,
    messages: o.messages,
    output_config: {
      effort: "medium" as const,
      ...(o.schema ? { format: { type: "json_schema" as const, schema: o.schema } } : {}),
    },
  };
  try {
    let text = "";
    let refused = false;
    if (CLAUDE_FALLBACK_MODELS.has(cfg.model)) {
      // On a safety decline, the API retries on a suitable model in the same call.
      const res = await client.beta.messages.create({ ...base, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
      refused = res.stop_reason === "refusal";
      for (const b of res.content) if (b.type === "text") text += b.text;
    } else {
      const res = await client.messages.create(base);
      refused = res.stop_reason === "refusal";
      for (const b of res.content) if (b.type === "text") text += b.text;
    }
    if (refused) throw new AiError("Claude declined to answer this.");
    if (!text.trim()) throw new AiError("Claude sent an empty answer.");
    return text.trim();
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw httpError("Claude", 401);
    if (e instanceof Anthropic.NotFoundError) throw httpError("Claude", 404);
    if (e instanceof Anthropic.RateLimitError) throw httpError("Claude", 429);
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new AiError("Claude took too long to answer.");
    if (e instanceof Anthropic.APIConnectionError) throw new AiError("Couldn't reach Claude.");
    if (e instanceof Anthropic.APIError) throw httpError("Claude", e.status ?? 500);
    throw new AiError("Claude request failed.");
  }
}

export function ask(cfg: ProviderConfig, o: AskOptions): Promise<string> {
  const timeoutMs = o.timeoutMs ?? 50_000;
  if (cfg.provider === "gemini") return askGemini(cfg, o, timeoutMs);
  if (cfg.provider === "anthropic") return askClaude(cfg, o, timeoutMs);
  return askOpenAiCompatible(cfg, o, timeoutMs);
}

/** Try the main provider, then the fallback. Throws with both reasons if neither answers. */
export async function askWithFallback(
  cfgs: { main: ProviderConfig | null; fallback: ProviderConfig | null },
  o: AskOptions,
  accept?: (text: string) => boolean,
): Promise<{ text: string; used: "main" | "fallback" }> {
  const reasons: string[] = [];
  for (const used of ["main", "fallback"] as const) {
    const cfg = cfgs[used];
    if (!cfg) continue;
    try {
      const text = await ask(cfg, o);
      if (accept && !accept(text)) throw new AiError("The answer wasn't in the expected format.");
      return { text, used };
    } catch (e) {
      const why = e instanceof AiError ? e.message : "Request failed.";
      reasons.push(cfgs.main && cfgs.fallback ? `${used === "main" ? "Main" : "Fallback"}: ${why}` : why);
    }
  }
  throw new AiError(reasons.length ? reasons.join(" ") : "Set up an AI provider in Settings first.");
}

/** Pull the first JSON object out of a model's answer (handles ```json fences). */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const v = JSON.parse(text.slice(start, end + 1));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
