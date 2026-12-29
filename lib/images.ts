// Checks for images people upload (doctor photos, logos). Server-only use.
export const ASSET_BUCKET = "doctor-assets";

const TYPES: Record<string, "jpg" | "png" | "webp"> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * The file's extension if it is really a JPG, PNG or WebP (by its first bytes,
 * not only by the type the browser claims), or null.
 */
export function imageKind(type: string, bytes: Uint8Array): "jpg" | "png" | "webp" | null {
  const ext = TYPES[type];
  if (!ext) return null;
  const sig = Array.from(bytes.slice(0, 12));
  const isJpg = sig[0] === 0xff && sig[1] === 0xd8;
  const isPng = sig[0] === 0x89 && sig[1] === 0x50 && sig[2] === 0x4e && sig[3] === 0x47;
  const isWebp = String.fromCharCode(...sig.slice(0, 4)) === "RIFF" && String.fromCharCode(...sig.slice(8, 12)) === "WEBP";
  return (ext === "jpg" && isJpg) || (ext === "png" && isPng) || (ext === "webp" && isWebp) ? ext : null;
}
