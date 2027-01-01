"use client";
// AI help inside the prescription writer: a suggestion panel whose items add
// with one tap, and a chat for quick clinical questions. Only clinical details
// are sent (never the patient's name, phone or ID); the doctor decides.
import { useEffect, useRef, useState } from "react";
import { Check, MessageCircle, Plus, RefreshCw, Send, Sparkles, X } from "lucide-react";
import { Alert, Button, ButtonLink, Modal, Skeleton } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import type { AiSuggestions } from "@/lib/ai/models";
import type { Gender, Medicine, Vitals } from "@/lib/doctor/types";

export type AiContext = {
  age: number | null;
  gender: Gender | null;
  allergies: string | null;
  vitals: Vitals;
  complaints: string;
  diagnosis: string;
  medicines: Medicine[];
  investigations: string;
  advice: string;
  past: { date: string; diagnosis: string; medicines: string[] }[];
};

// One settings check per page load, shared by every consultation.
let status: Promise<boolean> | null = null;
export const forgetAiStatus = () => {
  status = null;
};
function aiConfigured() {
  status ??= fetch("/api/doctor/ai/settings")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => !!j?.configured)
    .catch(() => {
      status = null;
      return false;
    });
  return status;
}
export function useAiConfigured() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    aiConfigured().then((v) => {
      if (live) setOk(v);
    });
    return () => {
      live = false;
    };
  }, []);
  return ok;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? "");
  return j as T;
}

function AddChip({ added, onClick, children, title }: { added: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  const { t } = useLang();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={added}
      title={title}
      className={cx(
        "inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-8 border px-2.5 py-1 text-left text-label-4 font-medium transition-colors duration-100",
        added ? "border-border-brand bg-brand-subtle text-text-brand" : "border-border-secondary bg-background-primary text-text-primary hover:border-border-brand hover:text-text-brand",
      )}
    >
      {added ? <Check size={14} aria-hidden className="shrink-0" /> : <Plus size={14} aria-hidden className="shrink-0 text-icon-tertiary" />}
      <span className="min-w-0">{children}</span>
      <span className="sr-only">{added ? t("(added)", "(যোগ হয়েছে)") : t("(add)", "(যোগ করুন)")}</span>
    </button>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-tiny font-semibold uppercase tracking-wide text-text-tertiary">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

const card = "flex flex-col gap-3 rounded-16 border border-border-brand bg-background-secondary p-4";

export function AiBar({
  context,
  added,
  onAdd,
}: {
  context: AiContext;
  added: { diagnosis: (s: string) => boolean; test: (s: string) => boolean; medicine: (s: string) => boolean; advice: (s: string) => boolean };
  onAdd: { diagnosis: (s: string) => void; test: (s: string) => void; medicine: (m: Medicine) => void; advice: (s: string) => void };
}) {
  const { t } = useLang();
  const configured = useAiConfigured();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AiSuggestions | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const canSuggest = !!(context.complaints.trim() || context.diagnosis.trim());

  async function suggest() {
    setBusy(true);
    setError("");
    try {
      const j = await post<{ suggestions: AiSuggestions }>("/api/doctor/ai/suggest", { context });
      setResult(j.suggestions);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("The AI couldn't answer.", "AI উত্তর দিতে পারেনি।"));
    } finally {
      setBusy(false);
    }
  }

  const title = (
    <h3 id="rx-ai" className="flex items-center gap-2 text-label-2 font-semibold text-text-primary">
      <Sparkles size={18} aria-hidden className="shrink-0 text-icon-brand" /> {t("AI help", "AI সহায়তা")}
    </h3>
  );
  if (configured === null) return <section aria-labelledby="rx-ai" aria-busy className={card}>{title}<Skeleton className="h-9 w-56 max-w-full" /></section>;
  if (!configured) {
    return (
      <section aria-labelledby="rx-ai" className={cx(card, "sm:flex-row sm:items-center sm:justify-between")}>
        <div className="min-w-0">
          {title}
          <p className="mt-1 text-body-2 text-text-secondary">{t("Suggests diagnoses, medicines, tests and advice from the complaints, and answers your questions. You choose what goes on the prescription.", "সমস্যা দেখে রোগ, ওষুধ, পরীক্ষা ও পরামর্শ সাজেস্ট করে, প্রশ্নের উত্তরও দেয়। প্রেসক্রিপশনে কী যাবে, আপনি ঠিক করবেন।")}</p>
        </div>
        <ButtonLink href="/doctor/settings#ai" size="sm" className="shrink-0 max-sm:w-full">{t("Set up AI", "AI চালু করুন")}</ButtonLink>
      </section>
    );
  }

  const empty = result && !result.diagnoses.length && !result.investigations.length && !result.medicines.length && !result.advice.length && !result.warnings.length;

  return (
    <section aria-labelledby="rx-ai" className={card}>
      <div>
        {title}
        <p className="mt-1 text-body-3 text-text-secondary">
          {canSuggest || result
            ? t("Tap a suggestion to add it. Check it before printing.", "যোগ করতে পরামর্শে চাপুন। প্রিন্টের আগে দেখে নিন।")
            : t("Write the complaints or a diagnosis above to get suggestions.", "পরামর্শ পেতে উপরে সমস্যা বা রোগ লিখুন।")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          leftIcon={<Sparkles size={16} aria-hidden />}
          loading={busy}
          disabled={busy || !canSuggest}
          onClick={suggest}
          title={canSuggest ? t("Suggest diagnoses, tests, medicines and advice", "রোগ, পরীক্ষা, ওষুধ ও পরামর্শ সাজেস্ট করুন") : t("Write the complaints or a diagnosis first", "আগে সমস্যা বা রোগ লিখুন")}
        >
          {busy ? t("Thinking…", "ভাবছে…") : result ? t("Suggest again", "আবার সাজেস্ট করুন") : t("Suggest with AI", "AI দিয়ে সাজেস্ট")}
        </Button>
        <Button size="sm" variant="secondary" leftIcon={<MessageCircle size={16} aria-hidden />} onClick={() => setChatOpen(true)}>
          {t("Ask AI", "AI-কে জিজ্ঞাসা")}
        </Button>
      </div>

      {error && <Alert status="error" title={t("No suggestions", "পরামর্শ আসেনি")} description={error} onDismiss={() => setError("")} />}

      {result && (
        <div className="rounded-16 border border-border-tertiary bg-background-primary p-3.5" aria-live="polite">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-label-3 font-semibold text-text-primary">
              <Sparkles size={15} aria-hidden className="text-icon-brand" /> {t("Suggestions", "পরামর্শ")}
            </p>
            <span className="flex gap-1">
              <Button size="xs" variant="ghost" iconOnly label={t("Suggest again", "আবার সাজেস্ট করুন")} leftIcon={<RefreshCw size={15} />} onClick={suggest} disabled={busy} />
              <Button size="xs" variant="ghost" iconOnly label={t("Close suggestions", "পরামর্শ বন্ধ করুন")} leftIcon={<X size={15} />} onClick={() => setResult(null)} />
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {result.warnings.length > 0 && (
              <Alert status="warning" title={t("Check", "দেখে নিন")} description={<ul className="list-disc pl-4">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>} />
            )}
            {result.diagnoses.length > 0 && (
              <Group label={t("Diagnosis", "রোগ")}>
                {result.diagnoses.map((d) => (
                  <AddChip key={d.name} added={added.diagnosis(d.name)} onClick={() => onAdd.diagnosis(d.name)} title={d.why}>
                    {d.name}
                    {d.why && <span className="block text-body-3 font-normal text-text-secondary">{d.why}</span>}
                  </AddChip>
                ))}
              </Group>
            )}
            {result.medicines.length > 0 && (
              <Group label={t("Medicines", "ওষুধ")}>
                {result.medicines.map((m) => (
                  <AddChip
                    key={m.name + m.strength}
                    added={added.medicine(m.name)}
                    onClick={() => onAdd.medicine({ name: m.name, dosage: m.strength, frequency: m.dose, duration: m.duration, instructions: m.instructions })}
                    title={m.why}
                  >
                    {m.name} {m.strength && <span className="font-normal text-text-secondary">{m.strength}</span>}
                    <span className="block text-body-3 font-normal text-text-secondary">{[m.dose, m.duration, m.instructions].filter(Boolean).join(" · ")}</span>
                  </AddChip>
                ))}
              </Group>
            )}
            {result.investigations.length > 0 && (
              <Group label={t("Tests", "পরীক্ষা")}>
                {result.investigations.map((x) => <AddChip key={x} added={added.test(x)} onClick={() => onAdd.test(x)}>{x}</AddChip>)}
              </Group>
            )}
            {result.advice.length > 0 && (
              <Group label={t("Advice", "পরামর্শ")}>
                {result.advice.map((x) => <AddChip key={x} added={added.advice(x)} onClick={() => onAdd.advice(x)}>{x}</AddChip>)}
              </Group>
            )}
            {empty && <p className="text-body-2 text-text-secondary">{t("No suggestions for this one. Add more detail to the complaints and try again.", "এর জন্য পরামর্শ নেই। সমস্যা আরও বিস্তারিত লিখে আবার চেষ্টা করুন।")}</p>}
          </div>
        </div>
      )}

      <AiChat open={chatOpen} onClose={() => setChatOpen(false)} context={context} />
    </section>
  );
}

type Msg = { role: "user" | "assistant"; content: string };

export function AiChat({ open, onClose, context }: { open: boolean; onClose: () => void; context: AiContext }) {
  const { t } = useLang();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [withPatient, setWithPatient] = useState(true);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  async function send() {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...messages, { role: "user" as const, content: q }];
    setMessages(next);
    setText("");
    setBusy(true);
    setError("");
    try {
      const j = await post<{ reply: string }>("/api/doctor/ai/chat", { messages: next, context: withPatient ? context : undefined });
      setMessages([...next, { role: "assistant", content: j.reply }]);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("The AI couldn't answer.", "AI উত্তর দিতে পারেনি।"));
      setMessages(messages);
      setText(q);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t("Ask AI", "AI-কে জিজ্ঞাসা")} description={t("Answers are for you to check. The patient's name and phone are never sent.", "উত্তর আপনি যাচাই করবেন। রোগীর নাম ও ফোন কখনও পাঠানো হয় না।")} size="lg">
      <div className="flex max-h-[55dvh] min-h-48 flex-col gap-3 overflow-y-auto py-1">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {[t("Dose of this medicine for this patient?", "এই রোগীর জন্য এই ওষুধের ডোজ কত?"), t("Any interactions with what I prescribed?", "যা দিয়েছি তার মধ্যে কোনো বিক্রিয়া আছে?"), t("Write the advice in Bangla", "পরামর্শ বাংলায় লিখুন"), t("What else should I rule out?", "আর কী কী বাদ দেওয়া দরকার?")].map((s) => (
              <button key={s} type="button" onClick={() => setText(s)} className="rounded-8 border border-border-tertiary px-2.5 py-1 text-label-4 text-text-secondary hover:border-border-secondary hover:text-text-primary">
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cx("max-w-[88%] whitespace-pre-wrap rounded-16 px-3.5 py-2.5 text-body-2", m.role === "user" ? "self-end bg-brand-subtle text-text-primary" : "self-start bg-background-secondary text-text-primary")}>
            {m.content}
          </div>
        ))}
        {busy && <div className="self-start rounded-16 bg-background-secondary px-3.5 py-2.5 text-body-2 text-text-tertiary">{t("Thinking…", "ভাবছে…")}</div>}
        <div ref={end} />
      </div>
      {error && <Alert status="error" title={t("No answer", "উত্তর আসেনি")} description={error} className="mt-2" />}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={2}
          placeholder={t("Ask about doses, interactions, differentials…", "ডোজ, বিক্রিয়া, সম্ভাব্য রোগ নিয়ে জিজ্ঞাসা করুন…")}
          aria-label={t("Your question", "আপনার প্রশ্ন")}
          className="min-h-10 w-full flex-1 resize-none rounded-16 border border-border-secondary bg-background-primary px-3.5 py-2 text-body-2 text-text-primary outline-none placeholder:text-text-tertiary focus:border-border-brand focus:shadow-focus-brand"
        />
        <Button htmlType="submit" iconOnly label={t("Send", "পাঠান")} leftIcon={<Send size={16} />} disabled={!text.trim() || busy} />
      </form>
      <label className="mt-2 flex items-center gap-2 text-body-3 text-text-secondary">
        <input type="checkbox" checked={withPatient} onChange={(e) => setWithPatient(e.target.checked)} className="accent-[var(--color-text-brand)]" />
        {t("Include this patient's age, sex, allergies, complaints and prescription", "এই রোগীর বয়স, লিঙ্গ, অ্যালার্জি, সমস্যা ও প্রেসক্রিপশন সাথে পাঠান")}
      </label>
    </Modal>
  );
}
