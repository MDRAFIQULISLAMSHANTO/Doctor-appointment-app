// Featured Icon (§11.18): draws the eye to the start of a message in modals,
// empty states and error pages. Style: light / ring. Color: gray / brand /
// success / warning / error. Size: sm / md / lg / xl.
import { cloneElement, isValidElement, type ReactElement } from "react";
import { cx } from "@/lib/cx";

type Color = "gray" | "brand" | "success" | "warning" | "error";
const BG: Record<Color, string> = {
  gray: "bg-background-tertiary text-icon-secondary",
  brand: "bg-brand-subtle text-icon-brand",
  success: "bg-status-success-lighter text-status-success-base",
  warning: "bg-status-warning-lighter text-status-warning-base",
  error: "bg-status-error-lighter text-status-error-base",
};
const RING: Record<Color, string> = {
  gray: "ring-background-secondary",
  brand: "ring-brand-subtle",
  success: "ring-status-success-lighter",
  warning: "ring-status-warning-lighter",
  error: "ring-status-error-lighter",
};
const SIZE = { sm: ["size-8", 16], md: ["size-10", 20], lg: ["size-12", 24], xl: ["size-14", 28] } as const;

export function FeaturedIcon({
  icon,
  color = "brand",
  style = "light",
  size = "md",
}: {
  icon: ReactElement<{ size?: number }>;
  color?: Color;
  style?: "light" | "ring";
  size?: keyof typeof SIZE;
}) {
  const [box, iconSize] = SIZE[size];
  return (
    <span
      className={cx(
        "grid shrink-0 place-items-center",
        box,
        BG[color],
        style === "light" ? "rounded-12" : cx("rounded-control ring-8", RING[color]),
      )}
      aria-hidden
    >
      {isValidElement(icon) ? cloneElement(icon, { size: iconSize }) : icon}
    </span>
  );
}
