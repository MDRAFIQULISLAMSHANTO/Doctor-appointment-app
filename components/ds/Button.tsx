// Button (handbook §11.9). Size: xs 32 / sm 40 / md 48 / lg 52.
// Type: primary / secondary / tertiary / ghost / link / destructive.
// One Primary per view. Loading keeps the label ("Saving…").
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Spinner } from "./Spinner";

export type ButtonSize = "xs" | "sm" | "md" | "lg";
export type ButtonType = "primary" | "secondary" | "tertiary" | "ghost" | "link" | "destructive";

type Common = {
  size?: ButtonSize;
  variant?: ButtonType;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** Icon-only buttons need `label`; it becomes the accessible name and tooltip. */
  iconOnly?: boolean;
  label?: string;
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
  children?: ReactNode;
};

function classes({ size = "md", variant = "primary", iconOnly, fullWidth, className }: Common) {
  return cx("btn", `btn-${size}`, `btn-${variant}`, iconOnly && "btn-icon", fullWidth && "w-full", className);
}

function Inner({ leftIcon, rightIcon, iconOnly, loading, children }: Common) {
  if (iconOnly) return <>{loading ? <Spinner size={16} /> : leftIcon ?? children}</>;
  return (
    <>
      {loading ? <Spinner size={16} /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </>
  );
}

export type ButtonProps = Common & Omit<ComponentProps<"button">, "type" | "children" | "className"> & {
  htmlType?: "button" | "submit" | "reset";
};

export function Button(props: ButtonProps) {
  const { size, variant, leftIcon, rightIcon, iconOnly, label, loading, fullWidth, className, children, htmlType = "button", disabled, ...rest } = props;
  return (
    <button
      type={htmlType}
      className={classes({ size, variant, iconOnly, fullWidth, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      {...rest}
    >
      <Inner {...{ leftIcon, rightIcon, iconOnly, loading, children }} />
    </button>
  );
}

export type ButtonLinkProps = Common & Omit<ComponentProps<typeof Link>, "children" | "className">;

/** A link that looks like a Button (navigation, not an action). */
export function ButtonLink(props: ButtonLinkProps) {
  const { size, variant, leftIcon, rightIcon, iconOnly, label, loading, fullWidth, className, children, ...rest } = props;
  return (
    <Link
      className={classes({ size, variant, iconOnly, fullWidth, className })}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      {...rest}
    >
      <Inner {...{ leftIcon, rightIcon, iconOnly, loading, children }} />
    </Link>
  );
}
