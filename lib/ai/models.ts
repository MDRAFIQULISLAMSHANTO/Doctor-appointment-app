// AI providers a doctor can plug in, shared by the settings screen and the
// server. "openai" means any service that speaks the OpenAI chat format
// (OpenAI, OpenRouter, Groq, DeepSeek…), several of which have free tiers.
export type Provider = "gemini" | "anthropic" | "openai";

export const PROVIDERS: { value: Provider; label: string; keyUrl: string; note: string }[] = [
  { value: "gemini", label: "Google Gemini", keyUrl: "https://aistudio.google.com/apikey", note: "Key from Google AI Studio. Has a free tier." },
  { value: "anthropic", label: "Claude (Anthropic)", keyUrl: "https://platform.claude.com/settings/keys", note: "Key from the Claude Console. Paid per use." },
  { value: "openai", label: "OpenAI-compatible", keyUrl: "https://openrouter.ai/keys", note: "OpenAI, OpenRouter, Groq, DeepSeek… Some have free models." },
];

export const MODELS: Record<Provider, { value: string; label: string }[]> = {
  gemini: [
    { value: "gemini-4-neon", label: "Gemini Neon · fast" },
    { value: "gemini-4-carbon", label: "Gemini Carbon · stronger" },
    { value: "gemini-flash-latest", label: "Latest Gemini Flash" },
  ],
  anthropic: [
    { value: "claude-opus-5-5", label: "Claude Opus 5.5 · most capable" },
    { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 · balanced" },
    { value: "claude-haiku-5-5", label: "Claude Haiku 5.5 · fastest" },
  ],
  openai: [], // typed by the doctor, e.g. "gpt-5-mini" or "meta-llama/llama-4-scout:free"
};

export const DEFAULT_MODEL: Record<Provider, string> = {
  gemini: "gemini-4-neon",
  anthropic: "claude-opus-5-5",
  openai: "",
};

// OpenAI-compatible services the server may call. A fixed list, not a typed
// address, so a saved setting can never point the server at another host.
export const OPENAI_SERVICES: { value: string; label: string }[] = [
  { value: "https://openrouter.ai/api/v1", label: "OpenRouter (has free models)" },
  { value: "https://api.groq.com/openai/v1", label: "Groq (has a free tier)" },
  { value: "https://api.openai.com/v1", label: "OpenAI" },
  { value: "https://api.deepseek.com/v1", label: "DeepSeek" },
  { value: "https://api.mistral.ai/v1", label: "Mistral" },
  { value: "https://api.together.xyz/v1", label: "Together AI" },
  { value: "https://api.cerebras.ai/v1", label: "Cerebras" },
  { value: "https://api.x.ai/v1", label: "xAI (Grok)" },
];
export const DEFAULT_BASE_URL = OPENAI_SERVICES[0].value;

export const isProvider = (v: unknown): v is Provider => v === "gemini" || v === "anthropic" || v === "openai";

/** What the browser may see about one saved provider: never the key itself. */
export type ProviderView = { provider: Provider; model: string; base_url: string | null; key_hint: string | null };
export type AiSettingsView = { enabled: boolean; main: ProviderView | null; fallback: ProviderView | null };

/** One suggestion set for the prescription writer. */
export type AiSuggestions = {
  diagnoses: { name: string; why: string }[];
  investigations: string[];
  medicines: { name: string; strength: string; dose: string; duration: string; instructions: string; why: string }[];
  advice: string[];
  warnings: string[];
};
