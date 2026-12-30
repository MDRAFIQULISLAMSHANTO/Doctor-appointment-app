// What a patient gives to open an account, checked on the server. Used by the
// phone sign-up and by "finish your profile" after Google.
import "server-only";
import { phoneVariants } from "@/lib/auth/identity";
import { has014 } from "@/lib/schema";
import { bdMobile } from "@/lib/staff";
import type { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;
export type Person = { phone: string; name: string; age: number; gender: "male" | "female" | "other" };

/** The details, or the field that needs fixing. */
export function readPerson(body: Record<string, unknown>): { ok: true; person: Person } | { ok: false; field: string; error: string } {
  const no = (field: string, error: string) => ({ ok: false as const, field, error });
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  if (name.length < 2) return no("name", "Enter your full name.");
  const phone = bdMobile(body.phone);
  if (!phone) return no("phone", "Enter a mobile number, like 01712-345678.");
  const age = body.age === "" || body.age === null || body.age === undefined ? NaN : Number(body.age);
  if (!Number.isInteger(age) || age < 0 || age > 130) return no("age", "Enter your age in years.");
  const gender = typeof body.gender === "string" ? body.gender.toLowerCase() : "";
  if (gender !== "male" && gender !== "female" && gender !== "other") return no("gender", "Choose female, male or other.");
  if (body.consent !== true) return no("consent", "Tick this to keep your visits and prescriptions here.");
  return { ok: true, person: { phone, name, age, gender } };
}

/** Does this number already open an account, however it was stored? */
export async function numberTaken(db: Db, phone: string, exceptPatientId?: string) {
  let q = db.from("patients").select("id").in("phone", phoneVariants(phone)).not("user_id", "is", null);
  if (exceptPatientId) q = q.neq("id", exceptPatientId);
  const { data, error } = await q.limit(1);
  if (error) throw new Error("lookup failed");
  return !!data?.length;
}

/** Always a new record: a typed number and name never open a clinic's records. */
export async function createPatient(db: Db, userId: string, p: Person) {
  const consent = (await has014(db)) ? { health_consent_at: new Date().toISOString() } : {};
  return db.from("patients").insert({ user_id: userId, ...p, has_portal_access: true, ...consent });
}

export const TAKEN = "This number already has an account.";
