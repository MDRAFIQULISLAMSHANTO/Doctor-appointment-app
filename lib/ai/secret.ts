// Doctors' AI provider keys are sealed with AES-256-GCM before they reach the
// database and opened only inside server routes. The key comes from AI_SECRET,
// or, when that isn't set, is derived from the service-role key (so rotating
// that key means doctors re-enter their AI keys; set AI_SECRET to avoid it).
import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function cipherKey() {
  const own = process.env.AI_SECRET;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!own && !service) throw new Error("AI_SECRET is not set.");
  return createHash("sha256").update(own ? `ai:${own}` : `ai-keys:${service}`).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

/** The stored key, or null when it is missing or can no longer be opened. */
export function unseal(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  const [v, iv, tag, body] = sealed.split(":");
  if (v !== "v1" || !iv || !tag || !body) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", cipherKey(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** "…a1B2": enough for the doctor to recognise the key, useless to anyone else. */
export const keyHint = (plain: string | null) => (plain ? `…${plain.slice(-4)}` : null);
