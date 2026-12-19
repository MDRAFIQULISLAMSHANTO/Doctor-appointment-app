// Badge (§11.6), Status Badge (§11.6) and Tag (§11.39).
// Accent colours are for categories only; status uses Status Badge, which
// always carries a text label and a dot or icon, never colour alone.
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cx } from "@/lib/cx";

export type BadgeColor = "gray" | "blue" | "orange" | "red" | "green" | "purple" | "sky" | "pink" | "teal" | "yellow" | "brand";

const LIGHT: Record<BadgeColor, string> = {
  gray: "bg-status-neutral-lighter text-status-neutral-dark",
  blue: "bg-status-info-lighter text-status-info-dark",
  orange: "bg-status-warning-lighter text-status-warning-dark",
  red: "bg-status-error-lighter text-status-error-dark",
  green: "bg-status-success-lighter text-status-success-dark",
  purple: "bg-accent-purple-lighter text-accent-purple-dark",
  sky: "bg-accent-sky-lighter text-accent-sky-dark",
  pink: "bg-accent-pink-lighter text-accent-pink-dark",
  teal: "bg-accent-teal-lighter text-accent-teal-dark",
  yellow: "bg-accent-yellow-lighter text-accent-yellow-dark",
  brand: "bg-brand-subtle text-text-brand",
};

/** Counts and categories (e.g. "Follow-up · 600", a count on a tab). */
export function Badge({
  color = "gray",
  size = "lg",
  leftIcon,
  children,
  className,
}: {
  color?: BadgeColor;
  size?: "lg" | "sm";
  leftIcon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-control font-medium",
        size === "lg" ? "h-6 px-2 text-label-4" : "h-5 px-1.5 text-tiny",
        LIGHT[color],
        className,
      )}
    >
      {leftIcon}
      {children}
    </span>
  );
}

export type StatusType = "completed" | "pending" | "error" | "information" | "disabled";

const STATUS: Record<StatusType, { cls: string; dot: string }> = {
  completed: { cls: "bg-status-success-lighter text-status-success-dark", dot: "bg-status-success-base" },
  pending: { cls: "bg-status-warning-lighter text-status-warning-dark", dot: "bg-status-warning-base" },
  error: { cls: "bg-status-error-lighter text-status-error-dark", dot: "bg-status-error-base" },
  information: { cls: "bg-status-info-lighter text-status-info-dark", dot: "bg-status-info-base" },
  disabled: { cls: "bg-status-neutral-lighter text-status-neutral-dark", dot: "bg-status-neutral-base" },
};

/** The status of an item in tables and cards. The label carries the meaning. */
export function StatusBadge({
  type,
  children,
  style = "light",
  size = "lg",
  icon,
}: {
  type: StatusType;
  children: ReactNode;
  style?: "light" | "stroke";
  size?: "lg" | "sm";
  /** Replaces the dot with an icon. */
  icon?: ReactNode;
}) {
  const s = STATUS[type];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-control font-medium",
        size === "lg" ? "h-6 px-2 text-label-4" : "h-5 px-1.5 text-tiny",
        style === "light" ? s.cls : "border border-border-secondary bg-background-primary text-text-primary",
      )}
    >
      {icon ?? <span className={cx("size-1.5 rounded-control", s.dot)} aria-hidden />}
      {children}
    </span>
  );
}

/** Keyword or filter chip, optionally removable or selectable (dosing chips). */
export function Tag({
  children,
  active,
  onClick,
  onDismiss,
  disabled,
  leftIcon,
  dismissLabel = "Remove",
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  onDismiss?: () => void;
  disabled?: boolean;
  leftIcon?: ReactNode;
  dismissLabel?: string;
}) {
  const base = cx(
    "inline-flex items-center gap-1.5 min-h-8 rounded-8 border px-2.5 text-label-3 font-medium transition-colors duration-100",
    disabled
      ? "border-border-disabled text-text-disabled"
      : active
        ? "border-border-brand bg-brand-subtle text-text-brand"
        : "border-border-secondary bg-background-primary text-text-primary",
  );
  const content = (
    <>
      {leftIcon}
      {children}
    </>
  );
  if (onDismiss) {
    return (
      <span className={base}>
        {content}
        <button type="button" onClick={onDismiss} disabled={disabled} aria-label={`${dismissLabel} ${typeof children === "string" ? children : ""}`.trim()} className="-mr-1 rounded-control p-0.5 text-icon-secondary hover:text-icon-primary">
          <X size={14} aria-hidden />
        </button>
      </span>
    );
  }
  if (onClick) {
    return (
      <button type="button" aria-pressed={active} onClick={onClick} disabled={disabled} className={cx(base, !disabled && !active && "hover:bg-background-hover")}>
        {content}
      </button>
    );
  }
  return <span className={base}>{content}</span>;
}
