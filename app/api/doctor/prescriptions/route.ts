import { NextRequest, NextResponse } from "next/server";
import { bad, ensurePatient, getDoctor, toRx, toVisits, unauthorised, PATIENT_COLS } from "@/lib/doctor/server";
import { normaliseMedicines } from "@/lib/doctor/types";
import { has012 } from "@/lib/schema";

const text = (v: unknown, max = 4000) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);

// POST /api/doctor/prescriptions
// body: { appointment_id, complaints, diagnosis, investigations, advice, medicines[],
//         notes, private_remarks, fee, next_appointment_date, vitals, complete }
// private_remarks are kept apart, for the doctor only: never printed, never
// shown to the patient. Changing a saved prescription keeps the old version.
// Saves the visit's prescription (one per visit; saving again updates it),
// always linked to the patient, and by default marks the visit Done.
export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const body = await req.json().catch(() => ({}));
  const appointmentId = typeof body.appointment_id === "string" ? body.appointment_id : "";
  if (!appointmentId) return bad("Missing visit.");

  const { data: apt } = await ctx.svc.from("appointments").select(`*, patients(${PATIENT_COLS})`).eq("id", appointmentId).eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (!apt) return bad("That visit wasn't found.", 404);

  // Every prescription belongs to a patient. Older guest bookings get one now.
  let patientId: string | null = apt.patient_id;
  if (!patientId) {
    const phone = String(apt.guest_phone ?? "").replace(/\D/g, "");
    if (phone.length < 6) return bad("Add the patient's phone number before saving.");
    const p = await ensurePatient(ctx, { phone, name: apt.guest_name ?? "Patient", age: apt.guest_age, gender: apt.guest_gender });
    patientId = p.id;
    await ctx.svc.from("appointments").update({ patient_id: patientId }).eq("id", apt.id);
  } else {
    // No link yet means the patient booked this visit themselves: they shared their profile.
    await ctx.svc.from("doctor_patients").upsert({ doctor_id: ctx.doctor.id, patient_id: patientId, shares_profile: true }, { onConflict: "doctor_id,patient_id", ignoreDuplicates: true });
  }

  const medicines = normaliseMedicines(body.medicines).slice(0, 40);
  const fee = body.fee === "" || body.fee === null || body.fee === undefined ? null : Math.max(0, Math.round(Number(body.fee) || 0));
  const next = typeof body.next_appointment_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.next_appointment_date) ? body.next_appointment_date : null;
  const vitals = body.vitals && typeof body.vitals === "object" ? Object.fromEntries(Object.entries(body.vitals).filter(([, v]) => typeof v === "string" && v.trim()).map(([k, v]) => [k, String(v).trim().slice(0, 20)])) : {};

  const row = {
    appointment_id: apt.id,
    doctor_id: ctx.doctor.id,
    patient_id: patientId,
    complaints: text(body.complaints),
    diagnosis: text(body.diagnosis, 1000),
    investigations: text(body.investigations),
    advice: text(body.advice),
    notes: text(body.notes),
    medicines,
    fee,
    next_appointment_date: next,
    vitals,
    updated_at: new Date().toISOString(),
  };
  if (!row.diagnosis && !row.complaints && medicines.length === 0 && !row.advice && !row.investigations) {
    return bad("Add a complaint, diagnosis, medicine or advice before saving.");
  }

  const full = await has012(ctx.svc);
  const { data: existing } = await ctx.svc.from("prescriptions").select("*").eq("appointment_id", apt.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing && full) {
    const changed = (["complaints", "diagnosis", "investigations", "advice", "notes", "next_appointment_date"] as const).some((k) => (existing[k] ?? null) !== row[k])
      || JSON.stringify(normaliseMedicines(existing.medicines)) !== JSON.stringify(medicines)
      || JSON.stringify(Object.entries(existing.vitals ?? {}).sort()) !== JSON.stringify(Object.entries(vitals).sort());
    if (changed) {
      const kept = await ctx.svc.from("prescription_history").insert({ prescription_id: existing.id, doctor_id: ctx.doctor.id, snapshot: existing });
      // Never overwrite a prescription the patient may be holding without keeping it.
      if (kept.error) return bad("Couldn't keep the earlier version, so nothing was changed. Try again.", 500);
      Object.assign(row, { edited_at: new Date().toISOString() });
    }
  }
  const saved = existing
    ? await ctx.svc.from("prescriptions").update(row).eq("id", existing.id).select("*").single()
    : await ctx.svc.from("prescriptions").insert(row).select("*").single();
  if (saved.error) return bad(saved.error.message, 500);

  let remarksSaved = true;
  if (typeof body.private_remarks === "string") {
    const remarks = text(body.private_remarks, 2000);
    const t = ctx.svc.from("prescription_private");
    const { error } = remarks
      ? await t.upsert({ prescription_id: saved.data.id, doctor_id: ctx.doctor.id, remarks, updated_at: new Date().toISOString() }, { onConflict: "prescription_id" })
      : await t.delete().eq("prescription_id", saved.data.id).eq("doctor_id", ctx.doctor.id);
    remarksSaved = !error || !remarks;
  }

  const visitPatch: Record<string, unknown> = { patient_id: patientId };
  // Once a fee is taken, it only changes through "Change fee", with a reason.
  if (fee !== null && !apt.paid_at) visitPatch.fee = fee;
  if (body.complete !== false) {
    visitPatch.status = "checked-out";
    visitPatch.completed_at = new Date().toISOString();
  }
  const { data: visit } = await ctx.svc.from("appointments").update(visitPatch).eq("id", apt.id).select(`*, patients(${PATIENT_COLS})`).single();

  return NextResponse.json({ remarksSaved, prescription: toRx(saved.data), visit: visit ? (await toVisits(ctx, [visit]))[0] : null });
}
