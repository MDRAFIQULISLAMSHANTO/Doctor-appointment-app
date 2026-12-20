// DELETE /api/patient/visits/:id → cancel an upcoming booking for one of this
// account's people. Frees the slot if no other booking holds it.
import { NextRequest, NextResponse } from "next/server";
import { fail, getAccount, signedOut } from "@/lib/patient/portal";

const todayDhaka = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const acc = await getAccount();
  if (!acc) return signedOut();
  const { id } = await params;
  const ids = acc.people.map((p) => p.id);
  if (!ids.length) return fail("That booking wasn't found.", 404);

  const { data: a } = await acc.svc.from("appointments").select("id, doctor_id, date, time_slot, status, patient_id").eq("id", id).in("patient_id", ids).maybeSingle();
  if (!a) return fail("That booking wasn't found.", 404);
  if (a.status !== "scheduled") return fail("Only bookings that haven't started can be cancelled.");
  if (a.date < todayDhaka()) return fail("That booking is in the past.");

  const { error } = await acc.svc.from("appointments").update({ status: "cancelled" }).eq("id", a.id).eq("status", "scheduled");
  if (error) return fail("Couldn't cancel it. Try again.", 500);

  const { count } = await acc.svc
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("doctor_id", a.doctor_id)
    .eq("date", a.date)
    .eq("time_slot", a.time_slot)
    .not("status", "in", "(cancelled,no-show)");
  if (!count) await acc.svc.from("booked_slots").delete().eq("doctor_id", a.doctor_id).eq("date", a.date).eq("time_slot", a.time_slot);
  return NextResponse.json({ ok: true });
}
