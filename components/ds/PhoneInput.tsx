"use client";
// Phone Input (handbook §11.41): country code + number. Book My Doc is
// Bangladesh-only for the MVP, so the code is fixed at +880.
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { FieldLabel, FieldMessage, fieldBoxClass, fieldInputClass, type FieldSize } from "./Field";

export type PhoneInputProps = Omit<ComponentProps<"input">, "size" | "type" | "onChange" | "value"> & {
  label?: string;
  hint?: ReactNode;
  error?: ReactNode;
  size?: FieldSize;
  value: string;
  onChange: (value: string) => void;
};

export function PhoneInput({ label = "Phone number", hint, error, size = "md", value, onChange, disabled, id, required, ...rest }: PhoneInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const msgId = `${inputId}-msg`;
  return (
    <div>
      <div className={cx(fieldBoxClass({ size, invalid: !!error, disabled }), label && "py-2.5")}>
        <div className="flex-1 min-w-0">
          {label && <FieldLabel htmlFor={inputId} required={required} disabled={disabled}>{label}</FieldLabel>}
          <div className="flex items-center gap-2">
            <span className={cx("shrink-0 font-medium", size === "md" ? "text-body-1" : "text-body-2", disabled ? "text-text-disabled" : "text-text-secondary")} aria-hidden>
              +880
            </span>
            <span className="h-4 w-px bg-border-secondary shrink-0" aria-hidden />
            <input
              id={inputId}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="01XXX-XXXXXX"
              className={cx(fieldInputClass, size === "md" ? "text-body-1" : "text-body-2")}
              value={value}
              onChange={(e) => onChange(e.target.value.replace(/[^\d\s+-]/g, "").slice(0, 16))}
              aria-invalid={error ? true : undefined}
              aria-describedby={error || hint ? msgId : undefined}
              disabled={disabled}
              required={required}
              {...rest}
            />
          </div>
        </div>
      </div>
      <FieldMessage id={msgId} error={error} hint={hint} />
    </div>
  );
}
