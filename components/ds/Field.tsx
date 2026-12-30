// Field Label + the v2.6 field box (handbook §9 "Forms", §11.41): the label sits
// INSIDE the field's box, so fields are taller than the pre-2.6 48 px. Shared by
// Text Input, Phone Input, Select and Text Area.
import type { ReactNode } from "react";
import { T } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";

export type FieldSize = "xs" | "sm" | "md";

export function FieldLabel({
  htmlFor,
  children,
  required,
  optional,
  disabled,
  className,
}: {
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cx("block text-label-4 font-medium", disabled ? "text-text-disabled" : "text-text-secondary", className)}
    >
      {children}
      {required && <span className="text-status-error-base" aria-hidden> *</span>}
      {optional && <span className="text-text-tertiary font-regular"> (<T en="optional" bn="ঐচ্ছিক" />)</span>}
    </label>
  );
}

/** Hint or error line under a field. Errors say what went wrong and how to fix it. */
export function FieldMessage({ id, error, hint }: { id: string; error?: ReactNode; hint?: ReactNode }) {
  if (error) {
    return (
      <p id={id} className="mt-1.5 px-4 text-body-3 text-status-error-base" role="alert">
        {error}
      </p>
    );
  }
  if (hint) return <p id={id} className="mt-1.5 px-4 text-body-3 text-text-secondary">{hint}</p>;
  return null;
}

/** The outlined box. `focus-within` draws Focus/Brand, or Focus/Error when invalid. */
export function fieldBoxClass({ size = "md", invalid, disabled, multiline }: { size?: FieldSize; invalid?: boolean; disabled?: boolean; multiline?: boolean }) {
  return cx(
    "group relative flex w-full border bg-background-primary shadow-regular-xs transition-[border-color,box-shadow] duration-100",
    multiline ? "rounded-16 flex-col px-4 pt-2 pb-2" : "rounded-control items-center gap-2",
    !multiline && size === "md" && "min-h-[var(--field-h-md)] px-5",
    !multiline && size === "sm" && "min-h-[var(--field-h-sm)] px-4",
    !multiline && size === "xs" && "min-h-[var(--field-h-xs)] px-3",
    disabled
      ? "bg-background-disabled border-border-disabled shadow-none cursor-not-allowed"
      : invalid
        ? "border-border-error focus-within:shadow-focus-error"
        : "border-border-secondary hover:border-icon-tertiary focus-within:border-border-brand focus-within:shadow-focus-brand",
  );
}

export const fieldInputClass =
  "w-full min-w-0 bg-transparent text-text-primary outline-none placeholder:text-text-tertiary disabled:text-text-disabled disabled:cursor-not-allowed focus-visible:shadow-none";
