// Card (§11.20), List Item (§11.23), Content Divider (§11.12), Link (§11.22).
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cx } from "@/lib/cx";

/** Groups related content. Don't nest cards. */
export function Card({
  style = "outline",
  padding = "default",
  title,
  description,
  action,
  footer,
  children,
  className,
  as: Tag = "section",
  headingLevel = 2,
}: {
  style?: "outline" | "elevated";
  padding?: "default" | "compact" | "none";
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
  /** The title's heading level; use 1 when the card is the page's main content. */
  headingLevel?: 1 | 2 | 3;
}) {
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3";
  const pad = padding === "default" ? "p-5 md:p-6" : padding === "compact" ? "p-4" : "";
  return (
    <Tag className={cx("rounded-card border border-border-tertiary bg-background-primary", style === "elevated" && "shadow-regular-sm", className)}>
      {(title || action) && (
        <header className={cx("flex items-start justify-between gap-4", padding === "none" ? "p-4 md:p-5" : pad, children !== undefined && "pb-0 md:pb-0")}>
          <div className="min-w-0">
            {title && <Heading className={cx("font-semibold text-text-primary", headingLevel === 1 ? "text-h5" : "text-h6")}>{title}</Heading>}
            {description && <p className="mt-1 text-body-2 text-text-secondary">{description}</p>}
          </div>
          {action}
        </header>
      )}
      {children !== undefined && <div className={cx(pad, !!(title || action) && padding !== "none" && "pt-4 md:pt-4")}>{children}</div>}
      {footer && <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border-tertiary px-5 py-4 md:px-6">{footer}</footer>}
    </Tag>
  );
}

/** Row in a list of people, records or messages. Interactive when href or onClick is set. */
export function ListItem({
  title,
  description,
  meta,
  leading,
  trailing,
  href,
  onClick,
  selected,
  size = "default",
  showChevron,
}: {
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  size?: "default" | "compact";
  showChevron?: boolean;
}) {
  const inner = (
    <>
      {leading && <span className="shrink-0">{leading}</span>}
      <span className="flex-1 min-w-0">
        <span className="block truncate text-label-3 font-medium text-text-primary">{title}</span>
        {description && <span className="mt-0.5 block text-body-3 text-text-secondary">{description}</span>}
      </span>
      {meta && <span className="shrink-0 text-body-3 text-text-tertiary">{meta}</span>}
      {trailing}
      {showChevron && <ChevronRight size={16} className="shrink-0 text-icon-tertiary" aria-hidden />}
    </>
  );
  const cls = cx(
    "flex w-full items-center gap-3 text-left",
    size === "default" ? "min-h-16 px-4 py-3" : "min-h-[var(--touch-target)] px-3 py-2",
    selected && "bg-background-selected",
    (href || onClick) && "transition-colors duration-100 hover:bg-background-hover",
  );
  if (href) return <Link href={href} className={cls} aria-current={selected ? "page" : undefined}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls} aria-pressed={selected}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export function Divider({ label, className }: { label?: ReactNode; className?: string }) {
  if (!label) return <hr className={cx("border-0 border-t border-border-tertiary", className)} />;
  return (
    <div className={cx("flex items-center gap-3 text-label-4 text-text-tertiary", className)} role="separator">
      <span className="h-px flex-1 bg-border-tertiary" />
      {label}
      <span className="h-px flex-1 bg-border-tertiary" />
    </div>
  );
}

/** Navigation to another page. Inline links are always underlined. */
export function TextLink({
  type = "standalone",
  size = "md",
  className,
  ...rest
}: ComponentProps<typeof Link> & { type?: "standalone" | "inline"; size?: "sm" | "md" | "lg" }) {
  return (
    <Link
      className={cx(
        "font-medium text-text-brand rounded-4",
        size === "sm" ? "text-label-4" : size === "md" ? "text-label-3" : "text-label-2",
        type === "inline" ? "underline underline-offset-2" : "hover:underline underline-offset-2",
        className,
      )}
      {...rest}
    />
  );
}
