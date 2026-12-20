"use client";
// AI help inside the prescription writer: a suggestion panel whose items add
// with one tap, and a chat for quick clinical questions. Only clinical details
// are sent (never the patient's name, phone or ID); the doctor decides.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, MessageCircle, Plus, RefreshCw, Send, Sparkles, X } from "lucide-react";
import { Alert, Button, Modal } from "@/components/ds";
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
  if (!res.ok) throw new Error(j.error ?? "The AI couldn't answer.");
  return j as T;
}

function AddChip({ added, onClick, children, title }: { added: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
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
      <span className="sr-only">{added ? "(added)" : "(add)"}</span>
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

export function AiBar({
  context,
  added,
  onAdd,
}: {
  context: AiContext;
  added: { diagnosis: (s: string) => boolean; test: (s: string) => boolean; medicine: (s: string) => boolean; advice: (s: string) => boolean };
  onAdd: { diagnosis: (s: string) => void; test: (s: string) => void; medicine: (m: Medicine) => void; advice: (s: string) => void };
}) {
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
      setError(e instanceof Error ? e.message : "The AI couldn't answer.");
    } finally {
      setBusy(false);
    }
  }

  if (configured === null) return null;
  if (!configured) {
    return (
      <p className="flex items-center gap-1.5 text-body-3 text-text-tertiary">
        <Sparkles size={14} aria-hidden /> AI suggestions are off.{" "}
        <Link href="/doctor/settings#ai" className="font-medium text-text-brand hover:underline">Set up AI</Link>
      </p>
    );
  }

  const empty = result && !result.diagnoses.length && !result.investigations.length && !result.medicines.length && !result.advice.length && !result.warnings.length;

  return (
    <section aria-label="AI assistant" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<Sparkles size={16} aria-hidden />}
          loading={busy}
          disabled={busy || !canSuggest}
          onClick={suggest}
          title={canSuggest ? "Suggest diagnoses, tests, medicines and advice" : "Write the complaints or a diagnosis first"}
        >
          {busy ? "Thinking…" : result ? "Suggest again" : "Suggest with AI"}
        </Button>
        <Button size="sm" variant="ghost" leftIcon={<MessageCircle size={16} aria-hidden />} onClick={() => setChatOpen(true)}>
          Ask AI
        </Button>
        {!canSuggest && !result && <span className="text-body-3 text-text-tertiary">Write the complaints first, then ask for suggestions.</span>}
      </div>

      {error && <Alert status="error" title="No suggestions" description={error} onDismiss={() => setError("")} />}

      {result && (
        <div className="rounded-16 border border-border-tertiary bg-background-secondary p-3.5" aria-live="polite">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-label-3 font-semibold text-text-primary">
              <Sparkles size={15} aria-hidden className="text-icon-brand" /> Suggestions
              <span className="font-normal text-text-tertiary max-sm:hidden">· tap to add, check before printing</span>
            </p>
            <span className="flex gap-1">
              <Button size="xs" variant="ghost" iconOnly label="Suggest again" leftIcon={<RefreshCw size={15} />} onClick={suggest} disabled={busy} />
              <Button size="xs" variant="ghost" iconOnly label="Close suggestions" leftIcon={<X size={15} />} onClick={() => setResult(null)} />
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {result.warnings.length > 0 && (
              <Alert status="warning" title="Check" description={<ul className="list-disc pl-4">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>} />
            )}
            {result.diagnoses.length > 0 && (
              <Group label="Diagnosis">
                {result.diagnoses.map((d) => (
                  <AddChip key={d.name} added={added.diagnosis(d.name)} onClick={() => onAdd.diagnosis(d.name)} title={d.why}>
                    {d.name}
                    {d.why && <span className="block text-body-3 font-normal text-text-secondary">{d.why}</span>}
                  </AddChip>
                ))}
              </Group>
            )}
            {result.medicines.length > 0 && (
              <Group label="Medicines">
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
              <Group label="Tests">
                {result.investigations.map((t) => <AddChip key={t} added={added.test(t)} onClick={() => onAdd.test(t)}>{t}</AddChip>)}
              </Group>
            )}
            {result.advice.length > 0 && (
              <Group label="Advice">
                {result.advice.map((t) => <AddChip key={t} added={added.advice(t)} onClick={() => onAdd.advice(t)}>{t}</AddChip>)}
              </Group>
            )}
            {empty && <p className="text-body-2 text-text-secondary">No suggestions for this one. Add more detail to the complaints and try again.</p>}
          </div>
        </div>
      )}

      <AiChat open={chatOpen} onClose={() => setChatOpen(false)} context={context} />
    </section>
  );
}

type Msg = { role: "user" | "assistant"; content: string };

export function AiChat({ open, onClose, context }: { open: boolean; onClose: () => void; context: AiContext }) {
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
      setError(e instanceof Error ? e.message : "The AI couldn't answer.");
      setMessages(messages);
      setText(q);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Ask AI" description="Answers are for you to check. The patient's name and phone are never sent." size="lg">
      <div className="flex max-h-[55dvh] min-h-48 flex-col gap-3 overflow-y-auto py-1">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {["Dose of this medicine for this patient?", "Any interactions with what I prescribed?", "Write the advice in Bangla", "What else should I rule out?"].map((s) => (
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
        {busy && <div className="self-start rounded-16 bg-background-secondary px-3.5 py-2.5 text-body-2 text-text-tertiary">Thinking…</div>}
        <div ref={end} />
      </div>
      {error && <Alert status="error" title="No answer" description={error} className="mt-2" />}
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
          placeholder="Ask about doses, interactions, differentials…"
          aria-label="Your question"
          className="min-h-10 w-full flex-1 resize-none rounded-16 border border-border-secondary bg-background-primary px-3.5 py-2 text-body-2 text-text-primary outline-none placeholder:text-text-tertiary focus:border-border-brand focus:shadow-focus-brand"
        />
        <Button htmlType="submit" iconOnly label="Send" leftIcon={<Send size={16} />} disabled={!text.trim() || busy} />
      </form>
      <label className="mt-2 flex items-center gap-2 text-body-3 text-text-secondary">
        <input type="checkbox" checked={withPatient} onChange={(e) => setWithPatient(e.target.checked)} className="accent-[var(--color-text-brand)]" />
        Include this patient&apos;s age, sex, allergies, complaints and prescription
      </label>
    </Modal>
  );
}
