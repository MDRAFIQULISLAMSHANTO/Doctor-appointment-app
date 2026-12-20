"use client";
// Settings → AI assistant: a main provider and an optional fallback, each with
// its own key. Keys go to the server once and are shown back only as "…a1B2".
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Alert, Button, Card, Select, TextInput, Toggle, useToast } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { DEFAULT_BASE_URL, DEFAULT_MODEL, MODELS, OPENAI_SERVICES, PROVIDERS, type AiSettingsView, type Provider, type ProviderView } from "@/lib/ai/models";
import { forgetAiStatus } from "../workspace/AiAssist";

type Slot = { provider: Provider | ""; model: string; base_url: string; key: string; key_hint: string | null };
const blank: Slot = { provider: "", model: "", base_url: "", key: "", key_hint: null };
const toSlot = (v: ProviderView | null): Slot =>
  v ? { provider: v.provider, model: v.model, base_url: v.base_url ?? "", key: "", key_hint: v.key_hint } : blank;
const toBody = (s: Slot) => (s.provider ? { provider: s.provider, model: s.model, base_url: s.base_url, key: s.key } : null);

function SlotFields({ title, slot, onChange, optional, saved }: { title: string; slot: Slot; onChange: (s: Slot) => void; optional?: boolean; saved: { provider: Provider | ""; base_url: string } }) {
  const info = PROVIDERS.find((p) => p.value === slot.provider);
  const models = slot.provider ? MODELS[slot.provider] : [];
  const modelOptions = models.some((m) => m.value === slot.model) || !slot.model ? models : [{ value: slot.model, label: slot.model }, ...models];
  const keyKept = slot.provider && slot.provider === saved.provider && (slot.provider !== "openai" || slot.base_url === saved.base_url) && slot.key_hint;
  return (
    <fieldset className="flex flex-col gap-3 rounded-16 border border-border-tertiary p-4">
      <legend className="px-1 text-label-3 font-semibold text-text-primary">{title}</legend>
      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label="Provider"
          value={slot.provider}
          onChange={(e) => {
            const p = e.target.value as Provider | "";
            onChange({ ...slot, provider: p, model: p ? DEFAULT_MODEL[p] : "", base_url: p === "openai" ? slot.base_url || DEFAULT_BASE_URL : "", key: "" });
          }}
          options={[...(optional ? [{ value: "", label: "None" }] : []), ...PROVIDERS.map((p) => ({ value: p.value, label: p.label }))]}
          placeholder={optional ? undefined : "Choose a provider"}
          hint={info?.note}
        />
        {slot.provider && (models.length ? (
          <Select label="Model" value={slot.model} onChange={(e) => onChange({ ...slot, model: e.target.value })} options={modelOptions} />
        ) : (
          <TextInput label="Model name" value={slot.model} onChange={(e) => onChange({ ...slot, model: e.target.value })} placeholder="e.g. gpt-5-mini" hint="Exactly as your provider lists it." />
        ))}
        {slot.provider === "openai" && (
          <div className="md:col-span-2">
            <Select label="Service" value={slot.base_url || DEFAULT_BASE_URL} onChange={(e) => onChange({ ...slot, base_url: e.target.value, key: "" })} options={OPENAI_SERVICES} hint="Changing the service needs that service's key." />
          </div>
        )}
        {slot.provider && (
          <div className="md:col-span-2">
            <PasswordInput
              label="API key"
              value={slot.key}
              onChange={(e) => onChange({ ...slot, key: e.target.value })}
              placeholder={keyKept ? `Saved key ${slot.key_hint}. Leave blank to keep it.` : "Paste the key"}
              autoComplete="off"
              hint={
                info && (
                  <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-text-brand hover:underline">
                    Get a {info.label} key <ExternalLink size={12} aria-hidden />
                  </a>
                )
              }
            />
          </div>
        )}
      </div>
    </fieldset>
  );
}

export function AiSettings() {
  const { show } = useToast();
  const [ready, setReady] = useState<boolean | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [main, setMain] = useState<Slot>(blank);
  const [fallback, setFallback] = useState<Slot>(blank);
  const [saved, setSaved] = useState<AiSettingsView | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<"main" | "fallback" | null>(null);

  const apply = (v: AiSettingsView) => {
    setSaved(v);
    setEnabled(v.enabled);
    setMain(toSlot(v.main));
    setFallback(toSlot(v.fallback));
  };

  useEffect(() => {
    fetch("/api/doctor/ai/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setReady(!!j?.ready);
        if (j?.settings) apply(j.settings);
      })
      .catch(() => setReady(false));
  }, []);

  async function save() {
    setSaving(true);
    const res = await fetch("/api/doctor/ai/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled, main: toBody(main), fallback: toBody(fallback) }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return show({ status: "error", title: "Not saved", description: j.error });
    apply(j.settings);
    forgetAiStatus();
    show({ status: "success", title: "AI settings saved", description: "Use Test to check each key." });
  }

  async function test(which: "main" | "fallback") {
    setTesting(which);
    const res = await fetch("/api/doctor/ai/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ which }) });
    const j = await res.json().catch(() => ({}));
    setTesting(null);
    if (!res.ok) return show({ status: "error", title: `${which === "main" ? "Main" : "Fallback"} didn't answer`, description: j.error });
    show({ status: "success", title: `${which === "main" ? "Main" : "Fallback"} works`, description: `Answered in ${(j.ms / 1000).toFixed(1)} s.` });
  }

  const dirty = (s: Slot, v: ProviderView | null) => s.provider !== (v?.provider ?? "") || s.model !== (v?.model ?? "") || s.base_url !== (v?.base_url ?? "") || !!s.key;
  const unsaved = !!saved && (enabled !== saved.enabled || dirty(main, saved.main) || dirty(fallback, saved.fallback));

  return (
    <div id="ai" className="scroll-mt-20">
      <Card
        title="AI assistant"
        description="Suggestions and a chat inside the prescription writer. Use your own key; if the main provider fails, the fallback answers."
        footer={
          ready ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {saved?.main?.key_hint && <Button variant="secondary" onClick={() => test("main")} loading={testing === "main"} disabled={!!testing || unsaved}>Test main</Button>}
              {saved?.fallback?.key_hint && <Button variant="secondary" onClick={() => test("fallback")} loading={testing === "fallback"} disabled={!!testing || unsaved}>Test fallback</Button>}
              <Button onClick={save} loading={saving} disabled={!main.provider}>{saving ? "Saving…" : "Save AI settings"}</Button>
            </div>
          ) : undefined
        }
      >
        {ready === null ? (
          <p className="mt-4 text-body-2 text-text-tertiary">Loading…</p>
        ) : !ready ? (
          <Alert className="mt-4" status="information" title="Almost ready" description="The AI assistant switches on after the database update 011 has been run." />
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <Toggle checked={enabled} onChange={setEnabled} label="Show AI in the prescription writer" description="Only clinical details are sent: age, sex, allergies, vitals, complaints and the prescription. Never the patient's name, phone or ID." />
            <SlotFields title="Main" slot={main} onChange={setMain} saved={{ provider: saved?.main?.provider ?? "", base_url: saved?.main?.base_url ?? "" }} />
            <SlotFields title="Fallback (optional)" slot={fallback} onChange={setFallback} optional saved={{ provider: saved?.fallback?.provider ?? "", base_url: saved?.fallback?.base_url ?? "" }} />
            <p className="text-body-3 text-text-tertiary">AI can be wrong. Every suggestion is added only when you tap it, and you check the prescription before printing.</p>
          </div>
        )}
      </Card>
    </div>
  );
}
