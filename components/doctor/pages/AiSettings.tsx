"use client";
// Settings → AI assistant: a main provider and an optional fallback, each with
// its own key. Keys go to the server once and are shown back only as "…a1B2".
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Alert, Button, Card, Select, TextInput, Toggle, useToast } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { DEFAULT_BASE_URL, DEFAULT_MODEL, MODELS, OPENAI_SERVICES, PROVIDERS, type AiSettingsView, type Provider, type ProviderView } from "@/lib/ai/models";
import { useLang } from "@/components/i18n/LangProvider";
import { forgetAiStatus } from "../workspace/AiAssist";

type Slot = { provider: Provider | ""; model: string; base_url: string; key: string; key_hint: string | null };
const blank: Slot = { provider: "", model: "", base_url: "", key: "", key_hint: null };
const toSlot = (v: ProviderView | null): Slot =>
  v ? { provider: v.provider, model: v.model, base_url: v.base_url ?? "", key: "", key_hint: v.key_hint } : blank;
const toBody = (s: Slot) => (s.provider ? { provider: s.provider, model: s.model, base_url: s.base_url, key: s.key } : null);

function SlotFields({ title, slot, onChange, optional, saved }: { title: string; slot: Slot; onChange: (s: Slot) => void; optional?: boolean; saved: { provider: Provider | ""; base_url: string } }) {
  const { t } = useLang();
  const info = PROVIDERS.find((p) => p.value === slot.provider);
  const models = slot.provider ? MODELS[slot.provider] : [];
  const modelOptions = models.some((m) => m.value === slot.model) || !slot.model ? models : [{ value: slot.model, label: slot.model }, ...models];
  const keyKept = slot.provider && slot.provider === saved.provider && (slot.provider !== "openai" || slot.base_url === saved.base_url) && slot.key_hint;
  return (
    <fieldset className="flex flex-col gap-3 rounded-16 border border-border-tertiary p-4">
      <legend className="px-1 text-label-3 font-semibold text-text-primary">{title}</legend>
      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label={t("Provider", "সেবা")}
          value={slot.provider}
          onChange={(e) => {
            const p = e.target.value as Provider | "";
            onChange({ ...slot, provider: p, model: p ? DEFAULT_MODEL[p] : "", base_url: p === "openai" ? slot.base_url || DEFAULT_BASE_URL : "", key: "" });
          }}
          options={[...(optional ? [{ value: "", label: t("None", "কোনোটি নয়") }] : []), ...PROVIDERS.map((p) => ({ value: p.value, label: p.label }))]}
          placeholder={optional ? undefined : t("Choose a provider", "সেবা বেছে নিন")}
          hint={info?.note}
        />
        {slot.provider && (models.length ? (
          <Select label={t("Model", "মডেল")} value={slot.model} onChange={(e) => onChange({ ...slot, model: e.target.value })} options={modelOptions} />
        ) : (
          <TextInput label={t("Model name", "মডেলের নাম")} value={slot.model} onChange={(e) => onChange({ ...slot, model: e.target.value })} placeholder="e.g. gpt-5-mini" hint={t("Exactly as your provider lists it.", "সেবাদাতা যেভাবে লেখে ঠিক সেভাবে।")} />
        ))}
        {slot.provider === "openai" && (
          <div className="md:col-span-2">
            <Select label={t("Service", "সার্ভিস")} value={slot.base_url || DEFAULT_BASE_URL} onChange={(e) => onChange({ ...slot, base_url: e.target.value, key: "" })} options={OPENAI_SERVICES} hint={t("Changing the service needs that service's key.", "সার্ভিস বদলালে সেই সার্ভিসের কী লাগবে।")} />
          </div>
        )}
        {slot.provider && (
          <div className="md:col-span-2">
            <PasswordInput
              label={t("API key", "API কী")}
              value={slot.key}
              onChange={(e) => onChange({ ...slot, key: e.target.value })}
              placeholder={keyKept ? t(`Saved key ${slot.key_hint}. Leave blank to keep it.`, `রাখা কী ${slot.key_hint}। একই রাখতে খালি রাখুন।`) : t("Paste the key", "কী পেস্ট করুন")}
              autoComplete="off"
              hint={
                info && (
                  <a href={info.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-text-brand hover:underline">
                    {t(`Get a ${info.label} key`, `${info.label} কী নিন`)} <ExternalLink size={12} aria-hidden />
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
  const { t } = useLang();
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
    if (!res.ok) return show({ status: "error", title: t("Not saved", "রাখা হয়নি"), description: j.error });
    apply(j.settings);
    forgetAiStatus();
    show({ status: "success", title: t("AI settings saved", "AI সেটিংস রাখা হয়েছে"), description: t("Use Test to check each key.", "প্রতিটি কী পরীক্ষা করতে টেস্ট চাপুন।") });
  }

  async function test(which: "main" | "fallback") {
    setTesting(which);
    const res = await fetch("/api/doctor/ai/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ which }) });
    const j = await res.json().catch(() => ({}));
    setTesting(null);
    if (!res.ok) return show({ status: "error", title: which === "main" ? t("Main didn't answer", "মূল AI উত্তর দেয়নি") : t("Fallback didn't answer", "বিকল্প AI উত্তর দেয়নি"), description: j.error });
    show({ status: "success", title: which === "main" ? t("Main works", "মূল AI চলছে") : t("Fallback works", "বিকল্প AI চলছে"), description: t(`Answered in ${(j.ms / 1000).toFixed(1)} s.`, `${(j.ms / 1000).toFixed(1)} সেকেন্ডে উত্তর দিয়েছে।`) });
  }

  const dirty = (s: Slot, v: ProviderView | null) => s.provider !== (v?.provider ?? "") || s.model !== (v?.model ?? "") || s.base_url !== (v?.base_url ?? "") || !!s.key;
  const unsaved = !!saved && (enabled !== saved.enabled || dirty(main, saved.main) || dirty(fallback, saved.fallback));

  return (
    <div id="ai" className="scroll-mt-20">
      <Card
        title={t("AI assistant", "AI সহকারী")}
        description={t("Suggestions and a chat inside the prescription writer. Use your own key; if the main provider fails, the fallback answers.", "প্রেসক্রিপশন লেখার সময় পরামর্শ ও চ্যাট। নিজের কী ব্যবহার করুন; মূল সেবা না চললে বিকল্পটি উত্তর দেয়।")}
        footer={
          ready ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {saved?.main?.key_hint && <Button variant="secondary" onClick={() => test("main")} loading={testing === "main"} disabled={!!testing || unsaved}>{t("Test main", "মূলটি টেস্ট")}</Button>}
              {saved?.fallback?.key_hint && <Button variant="secondary" onClick={() => test("fallback")} loading={testing === "fallback"} disabled={!!testing || unsaved}>{t("Test fallback", "বিকল্পটি টেস্ট")}</Button>}
              <Button onClick={save} loading={saving} disabled={!main.provider}>{saving ? t("Saving…", "রাখা হচ্ছে…") : t("Save AI settings", "AI সেটিংস রাখুন")}</Button>
            </div>
          ) : undefined
        }
      >
        {ready === null ? (
          <p className="mt-4 text-body-2 text-text-tertiary">{t("Loading…", "আসছে…")}</p>
        ) : !ready ? (
          <Alert className="mt-4" status="information" title={t("Almost ready", "প্রায় তৈরি")} description={t("The AI assistant switches on after the database update.", "ডাটাবেস আপডেটের পর AI সহকারী চালু হবে।")} />
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <Toggle checked={enabled} onChange={setEnabled} label={t("Show AI in the prescription writer", "প্রেসক্রিপশনে AI দেখান")} description={t("Only clinical details are sent: age, sex, allergies, vitals, complaints and the prescription. Never the patient's name, phone or ID.", "শুধু চিকিৎসার তথ্য যায়: বয়স, লিঙ্গ, অ্যালার্জি, ভাইটালস, সমস্যা ও প্রেসক্রিপশন। রোগীর নাম, ফোন বা আইডি কখনও নয়।")} />
            <SlotFields title={t("Main", "মূল")} slot={main} onChange={setMain} saved={{ provider: saved?.main?.provider ?? "", base_url: saved?.main?.base_url ?? "" }} />
            <SlotFields title={t("Fallback (optional)", "বিকল্প (ঐচ্ছিক)")} slot={fallback} onChange={setFallback} optional saved={{ provider: saved?.fallback?.provider ?? "", base_url: saved?.fallback?.base_url ?? "" }} />
            <p className="text-body-3 text-text-tertiary">{t("AI can be wrong. Every suggestion is added only when you tap it, and you check the prescription before printing.", "AI ভুল করতে পারে। আপনি চাপ দিলেই শুধু পরামর্শ যোগ হয়, আর প্রিন্টের আগে প্রেসক্রিপশন আপনি দেখে নেন।")}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
