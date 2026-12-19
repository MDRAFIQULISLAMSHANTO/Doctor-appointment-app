"use client";
// Segmented Control (handbook §11.43): 2–5 exclusive options side by side.
// Built as a radio group so arrow keys move the selection.
import { useId, useRef, type ReactNode } from "react";
import { cx } from "@/lib/cx";

export type Segment = { value: string; label: ReactNode; icon?: ReactNode; count?: number };

export function SegmentedControl({
  segments,
  value,
  onChange,
  label,
  size = "md",
  fullWidth,
}: {
  segments: Segment[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  size?: "sm" | "md";
  fullWidth?: boolean;
}) {
  const id = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = segments.findIndex((s) => s.value === value);

  function move(delta: number) {
    const next = (index + delta + segments.length) % segments.length;
    onChange(segments[next].value);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx("inline-flex gap-1 rounded-control bg-background-tertiary p-1", fullWidth && "flex w-full")}
    >
      {segments.map((s, i) => {
        const active = s.value === value;
        return (
          <button
            key={s.value}
            id={`${id}-${s.value}`}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (index === -1 && i === 0) ? 0 : -1}
            onClick={() => onChange(s.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); }
              if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); }
            }}
            className={cx(
              "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-control px-3 font-medium transition-colors duration-100",
              size === "md" ? "min-h-10 text-label-3" : "min-h-8 text-label-4",
              active ? "bg-background-primary text-text-primary shadow-regular-sm" : "text-text-secondary hover:text-text-primary",
            )}
          >
            {s.icon}
            {s.label}
            {s.count !== undefined && <span className="text-text-tertiary">{s.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
