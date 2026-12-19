// Tooltip (§11.44): short hint on hover or focus. Text only, no actions.
// Required on icon-only buttons (Button iconOnly also sets the native title).
import { useId, type ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Tooltip({ text, children, side = "top" }: { text: string; children: ReactNode; side?: "top" | "bottom" }) {
  const id = useId();
  return (
    <span className="group/tt relative inline-flex">
      {children}
      <span
        id={id}
        role="tooltip"
        className={cx(
          "pointer-events-none absolute left-1/2 z-[var(--z-index-tooltip)] -translate-x-1/2 whitespace-nowrap rounded-8 bg-background-dark-strong px-2 py-1 text-label-4 text-text-inverted opacity-0 transition-opacity duration-100",
          "group-hover/tt:opacity-100 group-focus-within/tt:opacity-100",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
        )}
      >
        {text}
      </span>
    </span>
  );
}
