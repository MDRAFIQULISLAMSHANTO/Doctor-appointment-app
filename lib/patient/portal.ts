// Server-only data for the patient portal. A signed-in account sees its own
// patient record plus the records it has added with a Patient ID and the
// portal code printed on a prescription (family members, or the person's own
// clinic record). Everything is read with the service key, always filtered by
// those record ids, so nothing depends on browser-side database rules.
import "server-only";
import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { normaliseMedicines } from "@/lib/doctor/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export const DOCTOR_COLS = "id, name, specialty, slug, hospital, address, city, phone, theme_color";
const PERSON_COLS = "id, patient_code, name, phone, age, gender, user_id";

export type PortalDoctor = { id: string; name: string; specialty: string | null; slug: string; hospital: string | null; address: string | null; city: string | null; phone: string | null; theme_color: string | null };
export type PortalPerson = { id: string; patient_code: string | null; name: string; phone: string; age: number | null; gender: "male" | "female" | "other" | null; self: boolean };

export async function getAccount() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const svc = createServiceClient();
  const { data: me } = await svc.from("patients").select(PERSON_COLS).eq("user_id", user.id).maybeSingle();
  // managed_by arrives with migration 011; before it, there are no added records.
  // A person with their own login is never shown through someone else's account.
  const added = await svc.from("patients").select(PERSON_COLS).eq("managed_by", user.id).is("user_id", null).order("created_at", { ascending: true });
  const people: PortalPerson[] = [
    ...(me ? [toPerson(me, true)] : []),
    ...((added.data ?? []) as Row[]).filter((p) => p.id !== me?.id).map((p) => toPerson(p, false)),
  ];
  return { user, svc, me: me as Row | null, people, canAdd: !added.error };
}

export type Account = NonNullable<Awaited<ReturnType<typeof getAccount>>>;

/** 10 random characters (40 bits), the same shape the database makes. */
export const newPortalCode = () => randomBytes(5).toString("hex").toUpperCase();

export const signedOut = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

function toPerson(p: Row, self: boolean): PortalPerson {
  return {
    id: p.id,
    patient_code: p.patient_code ?? null,
    name: p.name || "Patient",
    phone: p.phone ?? "",
    age: p.age ?? null,
    gender: ["male", "female", "other"].includes(p.gender) ? p.gender : null,
    self,
  };
}

export const toDoctor = (d: Row | null | undefined): PortalDoctor | null =>
  d ? { id: d.id, name: d.name, specialty: d.specialty ?? null, slug: d.slug, hospital: d.hospital ?? null, address: d.address ?? null, city: d.city ?? null, phone: d.phone ?? null, theme_color: d.theme_color ?? null } : null;

export function toPortalVisit(a: Row) {
  return {
    id: a.id as string,
    patient_id: a.patient_id as string,
    date: a.date as string,
    time_slot: a.time_slot as string,
    status: a.status as string,
    serial_number: (a.serial_number ?? null) as number | null,
    service: (a.service ?? null) as string | null,
    visit_type: (a.visit_type ?? null) as string | null,
    doctor: toDoctor(a.doctors),
  };
}

export function toPortalRx(r: Row) {
  return {
    id: r.id as string,
    patient_id: r.patient_id as string,
    appointment_id: (r.appointment_id ?? null) as string | null,
    date: String(r.appointments?.date ?? r.created_at ?? "").slice(0, 10),
    complaints: (r.complaints ?? null) as string | null,
    diagnosis: (r.diagnosis ?? null) as string | null,
    investigations: (r.investigations ?? null) as string | null,
    advice: (r.advice ?? null) as string | null,
    notes: (r.notes ?? null) as string | null,
    medicines: normaliseMedicines(r.medicines),
    vitals: (r.vitals ?? null) as Record<string, string> | null,
    next_appointment_date: (r.next_appointment_date ?? null) as string | null,
    file_url: (r.file_url ?? null) as string | null,
    doctor: toDoctor(r.doctors),
  };
}

export type PortalVisit = ReturnType<typeof toPortalVisit>;
export type PortalRx = ReturnType<typeof toPortalRx>;
