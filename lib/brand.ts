// Builds a design-system Brand mode (handbook §5) from a doctor's theme colour.
// Every component reads brand colour through these --brand-* roles, so a doctor
// portal re-brands by overriding them on a wrapper element.

export const DEFAULT_BRAND = "#1e6fd9";

// The BookMyDoc blue, exactly as the Figma Style Guide sets it. A doctor with no
// colour of their own gets these; other colours are stepped the same way below.
const DEFAULT_VARS: Record<string, string> = {
  "--brand-base": "#1e6fd9",
  "--brand-hover": "#185cb5",
  "--brand-pressed": "#134a93",
  "--brand-on-brand": "#ffffff",
  "--brand-subtle": "rgba(30, 111, 217, 0.1)",
  "--brand-subtle-hover": "rgba(30, 111, 217, 0.16)",
  "--brand-ring": "rgba(30, 111, 217, 0.24)",
  "--brand-text": "#1e6fd9",
};

// Teals that were the default before the blue brand. Doctors were saved with
// them without choosing a colour (doctors.theme_color DEFAULT '#14967F'), so
// they get the new blue rather than the old teal.
const OLD_DEFAULTS = new Set(["#14967f", "#0d7a66"]);

/** The doctor's own colour, or null when they never chose one. */
export function ownBrandColor(themeColor?: string | null): string | null {
  const rgb = parseHex(themeColor ?? "");
  if (!rgb) return null;
  const hex = toHex(rgb);
  return hex === DEFAULT_BRAND || OLD_DEFAULTS.has(hex) ? null : hex;
}

type RGB = [number, number, number];

function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

function luminance([r, g, b]: RGB): number {
  const c = [r, g, b].map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrastWithWhite(rgb: RGB): number {
  return 1.05 / (luminance(rgb) + 0.05);
}

function darken(rgb: RGB, factor: number): RGB {
  return rgb.map(v => v * (1 - factor)) as RGB;
}

/** Darken until white text on it reaches 4.5:1 (WCAG AA body text). */
function accessible(rgb: RGB): RGB {
  let out = rgb;
  for (let i = 0; i < 40 && contrastWithWhite(out) < 4.5; i++) out = darken(out, 0.05);
  return out;
}

function alpha([r, g, b]: RGB, a: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

/** The eight brand roles as CSS custom properties. */
export function brandVars(themeColor?: string | null): Record<string, string> {
  const own = ownBrandColor(themeColor);
  if (!own) return { ...DEFAULT_VARS };
  const base = accessible(parseHex(own)!);
  return {
    "--brand-base": toHex(base),
    // Same steps as the Style Guide blue: hover about 17% darker, pressed about 33%.
    "--brand-hover": toHex(darken(base, 0.17)),
    "--brand-pressed": toHex(darken(base, 0.33)),
    "--brand-on-brand": "#ffffff",
    "--brand-subtle": alpha(base, 0.1),
    "--brand-subtle-hover": alpha(base, 0.16),
    "--brand-ring": alpha(base, 0.24),
    "--brand-text": toHex(base),
  };
}

/** A `:root { … }` rule that applies the brand to the whole page. */
export function brandStyle(themeColor?: string | null): string {
  const vars = brandVars(themeColor);
  return `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";")}}`;
}
