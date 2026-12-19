// Skeleton (§11.34): grey placeholder while content loads, same size as the
// real content. Skeleton Pattern: list-item / card / table-row / kpi-tile.
import { cx } from "@/lib/cx";

export function Skeleton({ shape = "text", className }: { shape?: "text" | "heading" | "circle" | "rectangle" | "button"; className?: string }) {
  const base = {
    text: "h-3.5 w-full rounded-4",
    heading: "h-6 w-1/2 rounded-6",
    circle: "size-10 rounded-control",
    rectangle: "h-24 w-full rounded-12",
    button: "h-12 w-32 rounded-control",
  }[shape];
  return <span className={cx("block animate-pulse bg-background-tertiary", base, className)} aria-hidden />;
}

export function SkeletonPattern({ type = "list-item", count = 3, label = "Loading" }: { type?: "list-item" | "card" | "table-row" | "kpi-tile"; count?: number; label?: string }) {
  const rows = Array.from({ length: count });
  return (
    <div role="status" aria-label={label} aria-busy="true" className={cx(type === "kpi-tile" ? "grid grid-cols-2 gap-3 md:grid-cols-4" : "flex flex-col", type === "card" && "gap-4")}>
      {rows.map((_, i) => {
        if (type === "list-item") {
          return (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton shape="circle" />
              <div className="flex-1 space-y-2">
                <Skeleton className="w-2/5" />
                <Skeleton className="w-3/5 h-3" />
              </div>
            </div>
          );
        }
        if (type === "table-row") {
          return (
            <div key={i} className="flex items-center gap-4 border-b border-border-tertiary px-4 py-4">
              <Skeleton className="w-1/6" />
              <Skeleton className="w-1/4" />
              <Skeleton className="w-1/5" />
              <Skeleton className="w-1/6" />
            </div>
          );
        }
        if (type === "kpi-tile") {
          return (
            <div key={i} className="space-y-3 rounded-card border border-border-tertiary p-4">
              <Skeleton className="w-1/2 h-3" />
              <Skeleton shape="heading" />
            </div>
          );
        }
        return (
          <div key={i} className="space-y-3 rounded-card border border-border-tertiary p-5">
            <Skeleton shape="heading" />
            <Skeleton />
            <Skeleton className="w-4/5" />
          </div>
        );
      })}
      <span className="sr-only">{label}…</span>
    </div>
  );
}
