"use client";
// Toast (§11.4): temporary result of an action. Bottom-right on desktop, top on
// mobile; hides after about 5 s unless it has an action.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cx } from "@/lib/cx";
import { StatusIcon, type AlertStatus } from "./Alert";

export type ToastStatus = "neutral" | "success" | "error" | "warning" | "info";
type ToastItem = {
  id: number;
  status: ToastStatus;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
};

type ToastApi = { show: (t: Omit<ToastItem, "id">) => void };
const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast needs <ToastProvider>");
  return ctx;
}

const ICON: Record<ToastStatus, AlertStatus | null> = {
  neutral: null,
  success: "success",
  error: "error",
  warning: "warning",
  info: "information",
};
const ICON_COLOR: Record<ToastStatus, string> = {
  neutral: "",
  success: "text-status-success-base",
  error: "text-status-error-base",
  warning: "text-status-warning-base",
  info: "text-status-info-base",
};

function ToastView({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  useEffect(() => {
    if (item.action) return;
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [item.action, onClose]);
  const icon = ICON[item.status];
  return (
    <div className="pointer-events-auto flex w-full max-w-[var(--toast-max-w)] items-start gap-3 rounded-16 bg-background-primary p-4 shadow-layered-md fade-in-up">
      {icon && <StatusIcon status={icon} className={ICON_COLOR[item.status]} />}
      <div className="flex-1 min-w-0">
        <p className="text-label-3 font-medium text-text-primary">{item.title}</p>
        {item.description && <p className="mt-0.5 text-body-2 text-text-secondary">{item.description}</p>}
        {item.action && (
          <button type="button" className="btn btn-link btn-sm mt-2" onClick={() => { item.action!.onClick(); onClose(); }}>
            {item.action.label}
          </button>
        )}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="-m-1.5 grid size-8 place-items-center rounded-control text-icon-secondary hover:bg-background-hover">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback((t: Omit<ToastItem, "id">) => {
    setItems((prev) => [...prev.slice(-2), { ...t, id: Date.now() + Math.random() }]);
  }, []);
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className={cx(
          "pointer-events-none fixed inset-x-0 top-0 z-[var(--z-index-toast)] flex flex-col items-center gap-2 p-4",
          "md:inset-x-auto md:top-auto md:bottom-0 md:right-0 md:items-end md:p-6",
        )}
      >
        {items.map((item) => (
          <ToastView key={item.id} item={item} onClose={() => setItems((prev) => prev.filter((p) => p.id !== item.id))} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
