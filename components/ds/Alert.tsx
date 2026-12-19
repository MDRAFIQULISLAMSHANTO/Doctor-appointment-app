"use client";
// Alert (§11.4): inline status message near the content it refers to.
// Banner (§11.7): full-width page or section message, one at a time.
// Both always show a status icon next to the text (never colour alone).
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Sparkles, X, XCircle } from "lucide-react";
import { cx } from "@/lib/cx";

export type AlertStatus = "error" | "warning" | "success" | "information" | "feature";

const LIGHTER: Record<AlertStatus, string> = {
  error: "bg-status-error-lighter text-status-error-dark",
  warning: "bg-status-warning-lighter text-status-warning-dark",
  success: "bg-status-success-lighter text-status-success-dark",
  information: "bg-status-info-lighter text-status-info-dark",
  feature: "bg-brand-subtle text-text-brand",
};

const STROKE_ICON: Record<AlertStatus, string> = {
  error: "text-status-error-base",
  warning: "text-status-warning-base",
  success: "text-status-success-base",
  information: "text-status-info-base",
  feature: "text-icon-brand",
};

export function StatusIcon({ status, size = 20, className }: { status: AlertStatus; size?: number; className?: string }) {
  const props = { size, "aria-hidden": true, className: cx("shrink-0", className) } as const;
  switch (status) {
    case "error": return <XCircle {...props} />;
    case "warning": return <AlertTriangle {...props} />;
    case "success": return <CheckCircle2 {...props} />;
    case "feature": return <Sparkles {...props} />;
    default: return <Info {...props} />;
  }
}

type MessageProps = {
  status?: AlertStatus;
  style?: "lighter" | "stroke";
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
  /** Announce politely (default) or assertively (errors that block). */
  live?: "polite" | "assertive" | "off";
};

function Message({ status = "information", style = "lighter", title, description, action, onDismiss, className, live = "polite", banner }: MessageProps & { banner?: boolean }) {
  return (
    <div
      role={live === "assertive" ? "alert" : live === "polite" ? "status" : undefined}
      className={cx(
        "flex items-start gap-2.5",
        banner ? "px-4 py-3 md:px-6" : "rounded-12 px-3 py-2.5",
        style === "lighter" ? LIGHTER[status] : "border border-border-secondary bg-background-primary text-text-primary shadow-regular-xs",
        className,
      )}
    >
      <StatusIcon status={status} className={cx("mt-px", style === "stroke" && STROKE_ICON[status])} />
      <div className="flex-1 min-w-0">
        <p className="text-label-3 font-medium">{title}</p>
        {description && <div className="mt-0.5 text-body-2 opacity-90">{description}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-3">{action}</div>}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-m-1.5 grid size-8 place-items-center rounded-control hover:bg-background-hover">
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}

export function Alert(props: MessageProps) {
  return <Message {...props} />;
}

export function Banner(props: MessageProps) {
  return <Message {...props} banner />;
}
