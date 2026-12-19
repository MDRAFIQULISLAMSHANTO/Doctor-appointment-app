// Empty State (§11.49): what to show when there's nothing to display.
// Type: no-data / no-results / error / no-access. Size: default / compact.
import type { ReactNode } from "react";
import { Inbox, Lock, SearchX, TriangleAlert } from "lucide-react";
import { cx } from "@/lib/cx";
import { FeaturedIcon } from "./FeaturedIcon";

export type EmptyStateType = "no-data" | "no-results" | "error" | "no-access";

const ICON = {
  "no-data": { icon: <Inbox />, color: "brand" as const },
  "no-results": { icon: <SearchX />, color: "gray" as const },
  error: { icon: <TriangleAlert />, color: "error" as const },
  "no-access": { icon: <Lock />, color: "gray" as const },
};

export function EmptyState({
  type = "no-data",
  size = "default",
  title,
  description,
  primary,
  secondary,
  icon,
}: {
  type?: EmptyStateType;
  size?: "default" | "compact";
  title: ReactNode;
  description?: ReactNode;
  primary?: ReactNode;
  secondary?: ReactNode;
  icon?: ReactNode;
}) {
  const i = ICON[type];
  return (
    <div className={cx("mx-auto flex max-w-sm flex-col items-center text-center", size === "default" ? "py-12" : "py-6")}>
      {icon ?? <FeaturedIcon icon={i.icon} color={i.color} style="ring" size={size === "default" ? "lg" : "md"} />}
      <h2 className={cx("font-semibold text-text-primary", size === "default" ? "mt-5 text-h5" : "mt-3 text-h6")}>{title}</h2>
      {description && <p className="mt-1.5 text-body-2 text-text-secondary">{description}</p>}
      {(primary || secondary) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {secondary}
          {primary}
        </div>
      )}
    </div>
  );
}
