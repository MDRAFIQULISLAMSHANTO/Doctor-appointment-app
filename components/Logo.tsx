// BookMyDoc logo. The full logo is the Figma Style Guide artwork (blue mark,
// dark wordmark) in /logo.svg, drawn at its own proportions (121 × 27.89).
// `size` is the logo's height. The icon-only mark is the Figma mark
// (/landing/logo-mark.svg, 21.73 × 25.23); the light version is drawn in code.
type LogoProps = {
  size?: number;
  variant?: "dark" | "light";
  iconOnly?: boolean;
};

const LOGO_W = 121;
const LOGO_H = 27.8906;
const MARK_W = 21.7292;
const MARK_H = 25.2292;

const WORDMARK: Record<number, string> = {
  16: "text-label-3",
  20: "text-h6",
  24: "text-h5",
  28: "text-h4",
  32: "text-h3",
};

export function Logo({ size = 28, variant = "dark", iconOnly = false }: LogoProps) {
  if (!iconOnly && variant === "dark") {
    const height = Math.round(size * 100) / 100;
    const width = Math.round((size * LOGO_W) / LOGO_H);
    // eslint-disable-next-line @next/next/no-img-element -- small static SVG, no optimisation needed
    return <img src="/logo.svg" alt="BookMyDoc" width={width} height={height} className="block shrink-0" />;
  }
  if (iconOnly && variant === "dark") {
    const height = Math.round(size * 100) / 100;
    const width = Math.round(((size * MARK_W) / MARK_H) * 100) / 100;
    // eslint-disable-next-line @next/next/no-img-element -- small static SVG
    return <img src="/landing/logo-mark.svg" alt="BookMyDoc" width={width} height={height} className="block shrink-0" />;
  }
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
