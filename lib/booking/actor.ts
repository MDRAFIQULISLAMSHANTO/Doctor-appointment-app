// Who is at the desk: the doctor's assistant, or the doctor running it alone.
import "server-only";
import { getDoctor } from "@/lib/doctor/server";
import { getStaff } from "@/lib/staff";
import type { Actor } from "./desk";

/** Whose saved work a device holds: it is only ever sent under the same sign-in. */
export const staffOwner = (staffId: string) => `s:${staffId}`;
export const doctorOwner = (doctorId: string) => `d:${doctorId}`;

export async function getActor(): Promise<(Actor & { owner: string }) | null> {
  const s = await getStaff();
  if (s) return { ctx: s.ctx, name: s.staff.name, isDoctor: false, owner: staffOwner(s.staff.id) };
  const d = await getDoctor();
  return d ? { ctx: d, name: d.doctor.name, isDoctor: true, owner: doctorOwner(d.doctor.id) } : null;
}
