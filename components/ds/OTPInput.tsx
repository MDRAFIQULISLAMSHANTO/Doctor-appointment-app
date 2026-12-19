"use client";
// OTP Input (handbook §11.41): one box per digit. Digits: 4 / 6.
// State: Empty / Filling / Filled / Error. Paste and SMS autofill fill every box.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { FieldMessage } from "./Field";

export type OTPInputProps = {
  digits?: 4 | 6;
  value: string;
  onChange: (value: string) => void;
  /** Called once every box is filled. */
  onComplete?: (value: string) => void;
  error?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
};

export function OTPInput({ digits = 6, value, onChange, onComplete, error, hint, disabled, autoFocus, label = "Code" }: OTPInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const groupId = useId();
  const msgId = `${groupId}-msg`;
  const chars = value.padEnd(digits, " ").slice(0, digits).split("");

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  function set(next: string, focusIndex?: number) {
    const clean = next.replace(/\D/g, "").slice(0, digits);
    onChange(clean);
    if (focusIndex !== undefined) refs.current[Math.min(focusIndex, digits - 1)]?.focus();
    if (clean.length === digits) onComplete?.(clean);
  }

  return (
    <div>
      <div role="group" aria-label={label} aria-describedby={error || hint ? msgId : undefined} className="flex gap-2 justify-between max-w-[var(--otp-max-w)]">
        {chars.map((c, i) => (
          <input
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            aria-label={`${label} digit ${i + 1} of ${digits}`}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={digits}
            disabled={disabled}
            value={c.trim()}
            aria-invalid={error ? true : undefined}
            className={cx(
              "h-14 w-full min-w-0 max-w-12 rounded-12 border bg-background-primary text-center text-h4 font-semibold text-text-primary shadow-regular-xs outline-none transition-[border-color,box-shadow] duration-100",
              disabled
                ? "bg-background-disabled border-border-disabled text-text-disabled"
                : error
                  ? "border-border-error focus:shadow-focus-error"
                  : "border-border-secondary focus:border-border-brand focus:shadow-focus-brand",
            )}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "");
              if (!typed) return;
              if (typed.length > 1) {
                // Paste or SMS autofill into one box.
                set(value.slice(0, i) + typed, i + typed.length);
                return;
              }
              const arr = value.padEnd(digits, " ").split("");
              arr[i] = typed;
              set(arr.join("").replace(/\s+$/, "").replace(/\s/g, ""), i + 1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace") {
                e.preventDefault();
                if (c.trim()) {
                  set(value.slice(0, i) + value.slice(i + 1), i);
                } else if (i > 0) {
                  set(value.slice(0, i - 1) + value.slice(i), i - 1);
                }
              } else if (e.key === "ArrowLeft" && i > 0) {
                refs.current[i - 1]?.focus();
              } else if (e.key === "ArrowRight" && i < digits - 1) {
                refs.current[i + 1]?.focus();
              }
            }}
            onFocus={(e) => e.target.select()}
          />
        ))}
      </div>
      <FieldMessage id={msgId} error={error} hint={hint} />
    </div>
  );
}
