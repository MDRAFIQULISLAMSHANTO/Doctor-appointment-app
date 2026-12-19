// Proof that this browser just opened a password-reset link, so the "set new
// password" step can run without the old password. Signed with a server-only
// secret, tied to one user, valid for 15 minutes. A normal signed-in session
// has no such proof and must change its password with the current one.
import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

export const RESET_COOKIE = "bmd_pw_reset";
export const RESET_TTL_SECONDS = 15 * 60;

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const sign = (body: string) => createHmac("sha256", `pw-reset:${secret()}`).update(body).digest("base64url");

export function makeResetToken(userId: string) {
  const body = `${userId}.${Date.now() + RESET_TTL_SECONDS * 1000}`;
  return `${body}.${sign(body)}`;
}

export function checkResetToken(token: string | undefined, userId: string) {
  if (!token || !secret()) return false;
  const [uid, exp, sig] = token.split(".");
  if (!uid || !exp || !sig || uid !== userId || !(Number(exp) > Date.now())) return false;
  const want = sign(`${uid}.${exp}`);
  return sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}
