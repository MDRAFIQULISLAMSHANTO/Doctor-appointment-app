"use client";
// Navigation product components (§11.45) and Header (§11.46).
// Sidebar is the main navigation at 768 px and up; below it, Mobile Header
// (56 px top bar) + Mobile Tab Bar (3–5 areas) replace it.
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cx } from "@/lib/cx";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  /** Also active for these path prefixes. */
  match?: string[];
  /** Active only on exactly `href` (for a home item like "/patient"). */
  exact?: boolean;
};

export function isActive(item: NavItem, pathname: string) {
  if (item.exact) return pathname === item.href;
  const prefixes = [item.href, ...(item.match ?? [])];
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function Sidebar({ header, items, pathname, footer }: { header: ReactNode; items: NavItem[]; pathname: string; footer?: ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[var(--sidebar-w)] shrink-0 flex-col border-r border-border-tertiary bg-background-primary md:flex">
      <div className="border-b border-border-tertiary px-4 py-4">{header}</div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const active = isActive(item, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "relative flex min-h-10 items-center gap-3 rounded-10 px-3 text-label-3 font-medium transition-colors duration-100",
                    active ? "bg-background-selected text-text-brand" : "text-text-secondary hover:bg-background-hover hover:text-text-primary",
                  )}
                >
                  {active && <span className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-4 bg-brand-base" aria-hidden />}
                  <span className="flex [&>svg]:size-5" aria-hidden>{item.icon}</span>
                  <span className="flex-1">{item.label}</span>
                  {!!item.badge && <span className="rounded-control bg-brand-base px-1.5 text-label-4 text-text-on-brand">{item.badge}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {footer && <div className="border-t border-border-tertiary px-3 py-3">{footer}</div>}
    </aside>
  );
}

/** Signed-in user at the bottom of the Sidebar. */
export function SidebarUserCard({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-12 px-2 py-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-control bg-brand-subtle text-label-3 font-semibold text-text-brand" aria-hidden>
        {title.replace(/^Dr\.?\s*/i, "").trim().charAt(0).toUpperCase() || "?"}
      </span>
      <div className="flex-1 min-w-0">
        <p className="truncate text-label-3 font-medium text-text-primary">{title}</p>
        {description && <p className="truncate text-body-3 text-text-secondary">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Phone top bar. Type: title / back. */
export function MobileHeader({ title, backHref, trailing, leading }: { title: ReactNode; backHref?: string; trailing?: ReactNode; leading?: ReactNode }) {
  return (
    <header className="sticky top-0 z-[var(--z-index-sticky)] flex h-14 items-center gap-2 border-b border-border-tertiary bg-background-primary px-2 md:hidden">
      {backHref ? (
        <Link href={backHref} aria-label="Back" className="grid size-11 place-items-center rounded-control text-icon-primary hover:bg-background-hover">
          <ChevronLeft size={24} aria-hidden />
        </Link>
      ) : (
        <span className="pl-2">{leading}</span>
      )}
      <h1 className="flex-1 truncate text-h6 font-semibold text-text-primary">{title}</h1>
      {trailing && <div className="flex items-center">{trailing}</div>}
    </header>
  );
}

/** Bottom navigation for 3–5 areas below 768 px. */
export function MobileTabBar({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-[var(--z-index-sticky)] border-t border-border-tertiary bg-background-primary pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex">
        {items.slice(0, 5).map((item) => {
          const active = isActive(item, pathname);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx("relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-label-4 font-medium", active ? "text-text-brand" : "text-text-secondary")}
              >
                <span className="flex [&>svg]:size-6" aria-hidden>{item.icon}</span>
                {item.label}
                {!!item.badge && (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 rounded-control bg-status-error-base px-1 text-center text-tiny text-text-inverted">{item.badge}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Page header (Header · Section Header / Title layout): title, description, actions. */
export function PageHeader({ title, description, actions, hideTitleOnMobile = true }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; hideTitleOnMobile?: boolean }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div className={cx("min-w-0", hideTitleOnMobile && !description && "max-md:hidden")}>
        <h1 className={cx("text-h3 font-semibold text-text-primary", hideTitleOnMobile && "max-md:hidden")}>{title}</h1>
        {description && <p className="mt-1 text-body-2 text-text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}
