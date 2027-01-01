// A 6-digit code by SMS, to prove a number belongs to the person typing it.
// Used for patient sign-up, changing the number, a new password for accounts
// without an email, and (if switched on) bookings without an account.
//
// Off unless SMS_CODES=on and an SMS gateway is set up; bookings also need
// BOOKING_CODES=on. Once on, a code is always asked for: if the table from
// migration 016 is missing or the database is down, sending fails and nothing
// goes through unproven. Only a keyed hash of the code is kept.
import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { digits, type Lang } from "@/lib/i18n";
import { send, smsConfigured } from "@/lib/sms";
import type { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;

const MINUTES = 10;
const TRIES = 5;
const A_DAY_PER_NUMBER = 5;
const A_DAY_PER_VISITOR = 20;
const DAY_MS = 86_400_000;

export const codesOn = (forBooking = false) =>
  process.env.SMS_CODES === "on" && smsConfigured() && (!forBooking || process.env.BOOKING_CODES === "on");

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const mac = (text: string) => createHmac("sha256", `phone-code:${secret()}`).update(text).digest("base64url");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Who is asking, without keeping their address. Vercel sets this header itself. */
const visitor = (req: NextRequest) => mac(`ip:${(req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "").trim()}`);

export const SENT_TOO_MANY = "Too many codes were sent to this number today. Try again tomorrow.";
export const WAIT_A_MINUTE = "A code was just sent. Wait a minute before asking for another.";
export const NOT_SENT = "We couldn't send the code. Try again in a minute.";
export const WRONG_CODE = "That code is wrong or has expired. Check the latest message, or send a new code.";

export type CodeResult = { ok: true } | { ok: false; error: string; status: number };

/** Texts a new code. `purpose` ties it to one use, so it opens nothing else. */
export async function sendCode(db: Db, req: NextRequest, phone: string, purpose: string, lang: Lang): Promise<CodeResult> {
  const now = Date.now();
  const since = new Date(now - DAY_MS).toISOString();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const ip_hash = visitor(req);
  // Written down before counting, so several asked for at once can't slip past.
  // It starts out expired: a code only works once it was really sent, so asking
  // again and again never opens more chances to guess.
  const { data: row, error } = await db.from("phone_codes")
    .insert({ phone, purpose, code_hash: mac(`${phone}|${purpose}|${code}`), ip_hash, expires_at: new Date(0).toISOString() })
    .select("id").single();
  if (error || !row) return { ok: false, error: NOT_SENT, status: 500 };
  const undo = async (message: string, status: number): Promise<CodeResult> => {
    await db.from("phone_codes").delete().eq("id", row.id);
    return { ok: false, error: message, status };
  };
  const asked = () => db.from("phone_codes").select("id", { count: "exact", head: true }).neq("id", row.id);
  const [minute, day, visitorDay] = await Promise.all([
    asked().eq("phone", phone).gte("created_at", new Date(now - 60_000).toISOString()),
    asked().eq("phone", phone).gte("created_at", since),
    asked().eq("ip_hash", ip_hash).gte("created_at", since),
  ]);
  if (minute.error || day.error || visitorDay.error) return undo(NOT_SENT, 500);
  if (minute.count) return undo(WAIT_A_MINUTE, 429);
  if ((day.count ?? 0) >= A_DAY_PER_NUMBER || (visitorDay.count ?? 0) >= A_DAY_PER_VISITOR) return undo(SENT_TOO_MANY, 429);

  const body = lang === "bn"
    ? `আপনার BookMyDoc কোড ${digits("bn", code)}। ${digits("bn", MINUTES)} মিনিট চলবে। কাউকে দেবেন না।`
    : `Your BookMyDoc code is ${code}. It works for ${MINUTES} minutes. Don't share it with anyone.`;
  const sent = await send(phone, body);
  if (!sent.ok) return undo(NOT_SENT, 502);
  const { error: notLive } = await db.from("phone_codes").update({ expires_at: new Date(Date.now() + MINUTES * 60_000).toISOString() }).eq("id", row.id);
  if (notLive) return { ok: false, error: NOT_SENT, status: 500 };
  // Codes older than the limits look back are no use to anyone.
  await db.from("phone_codes").delete().lt("created_at", since);
  return { ok: true };
}

/** Right, and used up. Five wrong tries spend a code. */
export async function checkCode(db: Db, phone: string, purpose: string, typed: unknown): Promise<CodeResult> {
  const wrong: CodeResult = { ok: false, error: WRONG_CODE, status: 400 };
  const code = typeof typed === "string" ? typed.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/\D/g, "") : "";
  if (code.length !== 6) return wrong;
  const { data: row } = await db.from("phone_codes").select("id, code_hash, attempts").eq("phone", phone).eq("purpose", purpose)
    .is("used_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row || row.attempts >= TRIES) return wrong;
  // The try is counted first and only from the number just read, so guesses
  // sent at the same moment each cost one.
  const { data: counted } = await db.from("phone_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id).eq("attempts", row.attempts).is("used_at", null).select("id");
  if (!counted?.length) return wrong;
  if (!same(row.code_hash, mac(`${phone}|${purpose}|${code}`))) return wrong;
  const { data: used } = await db.from("phone_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id).is("used_at", null).select("id");
  return used?.length ? { ok: true } : wrong;
}

// This browser proved this number lately: don't ask again for each booking.
export const PROVEN_COOKIE = "bmd_phone";
export const PROVEN_SECONDS = 30 * 86_400;
export const proven = (phone: string) => {
  const exp = Date.now() + PROVEN_SECONDS * 1000;
  return `${exp}.${mac(`proven|${phone}|${exp}`)}`;
};
export function isProven(cookie: string | undefined, phone: string) {
  const [exp, sig] = (cookie ?? "").split(".");
  return !!sig && Number(exp) > Date.now() && same(sig, mac(`proven|${phone}|${exp}`));
}
