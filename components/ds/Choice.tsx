"use client";
// Checkbox + Checkbox Label (§11.10), Radio + Radio Label (§11.30),
// Toggle (§11.9). Each row is at least 44 px tall for touch (§15).
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";

type LabelParts = { label?: ReactNode; sublabel?: ReactNode; description?: ReactNode };

function LabelText({ id, label, sublabel, description, disabled }: LabelParts & { id: string; disabled?: boolean }) {
  if (!label) return null;
  return (
    <span className="flex flex-col gap-0.5">
      <span className={cx("text-label-3 font-medium", disabled ? "text-text-disabled" : "text-text-primary")}>
        {label}
        {sublabel && <span className="ml-1 font-regular text-text-secondary">{sublabel}</span>}
      </span>
      {description && <span id={`${id}-desc`} className="text-body-3 text-text-secondary">{description}</span>}
    </span>
  );
}

export type CheckboxProps = Omit<ComponentProps<"input">, "type"> & LabelParts & { indeterminate?: boolean };

export function Checkbox({ label, sublabel, description, disabled, id, className, indeterminate, ...rest }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <label htmlFor={inputId} className={cx("flex items-start gap-3 min-h-[var(--touch-target)] py-2.5", disabled ? "cursor-not-allowed" : "cursor-pointer", className)}>
      <input
        id={inputId}
        type="checkbox"
        disabled={disabled}
        ref={(el) => { if (el) el.indeterminate = !!indeterminate; }}
        aria-describedby={description ? `${inputId}-desc` : undefined}
        className="mt-0.5 shrink-0 rounded-4"
        {...rest}
      />
      <LabelText id={inputId} label={label} sublabel={sublabel} description={description} disabled={disabled} />
    </label>
  );
}

export type RadioOption = { value: string; label: ReactNode; sublabel?: ReactNode; description?: ReactNode; disabled?: boolean };

/** Exactly one option from 2–6. Arrow keys move between options (native). */
export function RadioGroup({
  name,
  legend,
  options,
  value,
  onChange,
  error,
  className,
}: {
  name: string;
  legend?: ReactNode;
  options: RadioOption[];
  value: string | null;
  onChange: (value: string) => void;
  error?: ReactNode;
  className?: string;
}) {
  const groupId = useId();
  return (
    <fieldset className={className} aria-describedby={error ? `${groupId}-err` : undefined}>
      {legend && <legend className="mb-1 text-label-3 font-medium text-text-primary">{legend}</legend>}
      <div className="flex flex-col">
        {options.map((o) => {
          const id = `${groupId}-${o.value}`;
          return (
            <label key={o.value} htmlFor={id} className={cx("flex items-start gap-3 min-h-[var(--touch-target)] py-2.5", o.disabled ? "cursor-not-allowed" : "cursor-pointer")}>
              <input
                id={id}
                type="radio"
                name={name}
                value={o.value}
                checked={value === o.value}
                disabled={o.disabled}
                onChange={() => onChange(o.value)}
                aria-describedby={o.description ? `${id}-desc` : undefined}
                className="mt-0.5 shrink-0"
              />
              <LabelText id={id} label={o.label} sublabel={o.sublabel} description={o.description} disabled={o.disabled} />
            </label>
          );
        })}
      </div>
      {error && <p id={`${groupId}-err`} role="alert" className="mt-1 text-body-3 text-status-error-base">{error}</p>}
    </fieldset>
  );
}

export type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  size?: "sm" | "md";
  disabled?: boolean;
} & LabelParts & { id?: string; className?: string };

/** A setting that applies at once. Use Checkbox for form choices. */
export function Toggle({ checked, onChange, size = "md", disabled, label, sublabel, description, id, className }: ToggleProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const track = size === "md" ? "h-6 w-11" : "h-5 w-9";
  const knob = size === "md" ? "size-5" : "size-4";
  const shift = size === "md" ? "translate-x-5" : "translate-x-4";
  return (
    <div className={cx("flex items-start justify-between gap-4 min-h-[var(--touch-target)] py-2.5", className)}>
      {label && (
        <label htmlFor={switchId} className={disabled ? "cursor-not-allowed" : "cursor-pointer"}>
          <LabelText id={switchId} label={label} sublabel={sublabel} description={description} disabled={disabled} />
        </label>
      )}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${switchId}-desc` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative shrink-0 inline-flex items-center rounded-control p-0.5 transition-colors duration-150 disabled:opacity-[var(--opacity-disabled)] disabled:cursor-not-allowed",
          // 44 px hit area around the visual track.
          "before:absolute before:-inset-2.5 before:content-['']",
          track,
          checked ? "bg-brand-base" : "bg-background-pop",
        )}
      >
        <span className={cx("rounded-control bg-static-white shadow-regular-sm transition-transform duration-150", knob, checked ? shift : "translate-x-0")} />
      </button>
    </div>
  );
}
