"use client";
// Small tap-to-fill chips used across the prescription writer.
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Chip({ children, active, onClick, title }: { children: ReactNode; active?: boolean; onClick: () => void; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={cx(
        "inline-flex min-h-7 items-center rounded-8 border px-2 text-label-4 font-medium transition-colors duration-100",
        active ? "border-border-brand bg-brand-subtle text-text-brand" : "border-border-tertiary bg-background-primary text-text-secondary hover:border-border-secondary hover:text-text-primary",
      )}
    >
      {children}
    </button>
  );
}

export function ChipRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {label && <span className="mr-1 text-tiny font-medium uppercase tracking-wide text-text-tertiary">{label}</span>}
      {children}
    </div>
  );
}

/** Adds a phrase to free text on its own line, or removes it if it's already there. */
export function togglePhrase(text: string, phrase: string, sep = "\n") {
  const parts = text.split(sep).map((s) => s.trim()).filter(Boolean);
  const i = parts.findIndex((p) => p.toLowerCase() === phrase.toLowerCase());
  if (i >= 0) parts.splice(i, 1);
  else parts.push(phrase);
  return parts.join(sep);
}

export const hasPhrase = (text: string, phrase: string, sep = "\n") =>
  text.split(sep).some((p) => p.trim().toLowerCase() === phrase.toLowerCase());
