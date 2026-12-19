"use client";
// Text Area (handbook §11.40): multi-line input with label, hint and counter.
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { FieldLabel, FieldMessage, fieldBoxClass, fieldInputClass } from "./Field";

export type TextAreaProps = ComponentProps<"textarea"> & {
  label?: string;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  showCount?: boolean;
};

export function TextArea({ label, hint, error, optional, showCount, disabled, required, id, maxLength, value, className, rows = 3, ...rest }: TextAreaProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const msgId = `${inputId}-msg`;
  const length = typeof value === "string" ? value.length : 0;
  return (
    <div>
      <div className={fieldBoxClass({ invalid: !!error, disabled, multiline: true })}>
        {label && <FieldLabel htmlFor={inputId} required={required} optional={optional} disabled={disabled}>{label}</FieldLabel>}
        <textarea
          id={inputId}
          rows={rows}
          className={cx(fieldInputClass, "resize-y text-body-1 mt-0.5", className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined}
          disabled={disabled}
          required={required}
          maxLength={maxLength}
          value={value}
          {...rest}
        />
        {showCount && maxLength && (
          <span className="self-end text-body-3 text-text-tertiary">{length}/{maxLength}</span>
        )}
      </div>
      <FieldMessage id={msgId} error={error} hint={hint} />
    </div>
  );
}
