// BookMyDoc logo: product mark filled with the brand colour, wordmark in the
// system typeface. Sizes follow the icon wrapper (16 / 20 / 24 / 28 / 32).
type LogoProps = {
  size?: number;
  variant?: "dark" | "light";
  iconOnly?: boolean;
};

const WORDMARK: Record<number, string> = {
  16: "text-label-3",
  20: "text-h6",
  24: "text-h5",
  28: "text-h4",
  32: "text-h3",
};

export function Logo({ size = 28, variant = "dark", iconOnly = false }: LogoProps) {
  const text = variant === "light" ? "text-text-inverted" : "text-text-primary";
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className="shrink-0">
        <rect width="40" height="40" rx="10" className="fill-brand-base" />
        <rect x="18" y="8" width="4" height="24" rx="2" className="fill-icon-on-brand" />
        <rect x="8" y="18" width="24" height="4" rx="2" className="fill-icon-on-brand" />
      </svg>
      {!iconOnly && (
        <span className={`${WORDMARK[size] ?? "text-h4"} font-bold tracking-tight ${text}`}>
          Book<span className="text-text-brand">My</span>Doc
        </span>
      )}
    </span>
  );
}
