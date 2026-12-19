"use client";
// Modal (§11.25): blocking dialog for a short task, centred over
// Overlay/Default. Built on <dialog>: focus is trapped, Esc closes it, and focus
// returns to the trigger on close (§15). Type: default / destructive.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cx } from "@/lib/cx";
import { FeaturedIcon } from "./FeaturedIcon";
import { AlertTriangle } from "lucide-react";

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  type?: "default" | "destructive";
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  showClose?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
};

const WIDTH = { sm: "md:max-w-[var(--modal-w-sm)]", md: "md:max-w-[var(--modal-w-md)]", lg: "md:max-w-[var(--modal-w-lg)]" };

export function Modal({ open, onClose, title, description, type = "default", size = "sm", icon, showClose = true, footer, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const shownIcon = icon ?? (type === "destructive" ? <FeaturedIcon color="error" icon={<AlertTriangle aria-hidden />} /> : null);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx(
        "m-0 mt-auto w-full max-w-none rounded-t-modal bg-background-primary p-0 text-text-primary shadow-layered-lg backdrop:bg-overlay-default",
        "md:m-auto md:rounded-modal",
        WIDTH[size],
      )}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-start gap-4 px-5 pt-5 md:px-6 md:pt-6">
          {shownIcon}
          <div className="flex-1 min-w-0">
            <h2 id={titleId} className="text-h5 font-semibold">{title}</h2>
            {description && <p id={descId} className="mt-1 text-body-2 text-text-secondary">{description}</p>}
          </div>
          {showClose && (
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-control text-icon-secondary hover:bg-background-hover">
              <X size={20} aria-hidden />
            </button>
          )}
        </div>
        {children && <div className="overflow-y-auto px-5 pt-4 md:px-6">{children}</div>}
        {footer && (
          <div className="mt-5 flex flex-col-reverse gap-3 border-t border-border-tertiary px-5 py-4 md:flex-row md:justify-end md:px-6">
            {footer}
          </div>
        )}
        {!footer && <div className="h-5 md:h-6" />}
      </div>
    </dialog>
  );
}
