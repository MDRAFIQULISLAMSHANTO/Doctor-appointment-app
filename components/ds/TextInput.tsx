"use client";
// Text Input (handbook §11.41). Size: xs / sm / md. State via CSS (hover, focus)
// and props (disabled, error). Label sits inside the box (v2.6).
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { FieldLabel, FieldMessage, fieldBoxClass, fieldInputClass, type FieldSize } from "./Field";

export type TextInputProps = Omit<ComponentProps<"input">, "size"> & {
  label?: string;
  hint?: ReactNode;
  error?: ReactNode;
  size?: FieldSize;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  optional?: boolean;
  containerClassName?: string;
};

export function TextInput({ label, hint, error, size = "md", leftIcon, rightSlot, optional, required, disabled, id, containerClassName, className, ...rest }: TextInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const msgId = `${inputId}-msg`;
  return (
    <div className={containerClassName}>
      <div className={cx(fieldBoxClass({ size, invalid: !!error, disabled }), label && "py-2.5")}>
        {leftIcon && <span className="text-icon-secondary shrink-0 flex">{leftIcon}</span>}
        <div className="flex-1 min-w-0">
          {label && <FieldLabel htmlFor={inputId} required={required} optional={optional} disabled={disabled}>{label}</FieldLabel>}
          <input
            id={inputId}
            className={cx(fieldInputClass, size === "md" ? "text-body-1" : "text-body-2", className)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? msgId : undefined}
            required={required}
            disabled={disabled}
            {...rest}
          />
        </div>
        {rightSlot}
      </div>
      <FieldMessage id={msgId} error={error} hint={hint} />
    </div>
  );
}
