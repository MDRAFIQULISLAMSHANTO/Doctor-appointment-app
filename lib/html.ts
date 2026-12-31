// Builds HTML for print windows. Everything put into html`…` is escaped, so a
// name or complaint typed by a patient can never run as code in the doctor's
// window. Only pieces that were themselves made with html`…` pass through.
class Html {
  constructor(private readonly text: string) {}
  toString() { return this.text; }
}

const CHARS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function piece(v: unknown): string {
  if (v instanceof Html) return v.toString();
  if (Array.isArray(v)) return v.map(piece).join("");
  return String(v ?? "").replace(/[&<>"']/g, (c) => CHARS[c]);
}

export function html(parts: TemplateStringsArray, ...values: unknown[]) {
  return new Html(parts.reduce((out, p, i) => out + p + (i < values.length ? piece(values[i]) : ""), ""));
}
