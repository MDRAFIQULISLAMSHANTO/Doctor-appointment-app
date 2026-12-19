"use client";
// Select (handbook §11.16): pick one value from 5+ options (2–4 → Radio or
// Segmented Control). Uses the native list so phones get their own picker.
import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "@/lib/cx";
import { FieldLabel, FieldMessage, fieldBoxClass, fieldInputClass, type FieldSize } from "./Field";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<ComponentProps<"select">, "size"> & {
  label?: string;
  hint?: ReactNode;
  error?: ReactNode;
  size?: FieldSize;
  options: SelectOption[];
  placeholder?: string;
  leftIcon?: ReactNode;
};

export function Select({ label, hint, error, size = "md", options, placeholder, leftIcon, disabled, required, id, className, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const msgId = `${selectId}-msg`;
  return (
    <div>
      <div className={cx(fieldBoxClass({ size, invalid: !!error, disabled }), label && "py-2.5")}>
        {leftIcon && <span className="text-icon-secondary shrink-0 flex">{leftIcon}</span>}
        <div className="flex-1 min-w-0">
          {label && <FieldLabel htmlFor={selectId} required={required} disabled={disabled}>{label}</FieldLabel>}
          <select
            id={selectId}
            className={cx(fieldInputClass, "appearance-none cursor-pointer pr-6", size === "md" ? "text-body-1" : "text-body-2", className)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? msgId : undefined}
            disabled={disabled}
            required={required}
            {...rest}
          >
            {placeholder && <option value="" disabled>{placeholder}</option>}
            {options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
            ))}
          </select>
        </div>
        <ChevronDown size={20} className="pointer-events-none shrink-0 text-icon-secondary" aria-hidden />
      </div>
      <FieldMessage id={msgId} error={error} hint={hint} />
    </div>
  );
}
