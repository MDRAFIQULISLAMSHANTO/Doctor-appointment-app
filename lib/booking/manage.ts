// A booking opened from its own link (/b/<token>): the ticket, moving it and
// cancelling it (Patient journey 4.17–4.20, 5.1–5.10). The link is the key:
// 128 random bits, sent only to the number it was booked on.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";
import { feesOf } from "@/lib/fees";
import { clinicNow, parseTime } from "./slots";

type Db = ReturnType<typeof createServiceClient>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export const MAX_MOVES = 2;
export const CHANGE_CUTOFF_MINUTES = 60;

export async function findByToken(db: Db, token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const { data } = await db.from("appointments").select("*, doctors(*), patients(name, phone, age, gender)").eq("manage_token", token).maybeSingle();
  if (!data) return null;
  const a = data as Row;
  const d = (Array.isArray(a.doctors) ? a.doctors[0] : a.doctors) as Row | null;
  const p = (Array.isArray(a.patients) ? a.patients[0] : a.patients) as Row | null;
  if (!d) return null;
  return { a, d, p };
}

/** Minutes from now (at the clinic) until the booked time; negative once it has passed. */
export function minutesUntil(date: string, slot: string, now = clinicNow()) {
  const days = Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(now.date + "T00:00:00Z")) / 86_400_000);
  return days * 1440 + parseTime(slot) - now.minutes;
}

export type TicketState = "upcoming" | "today" | "past" | "cancelled" | "done" | "missed";

export function ticketOf(a: Row, d: Row, p: Row | null) {
  const now = clinicNow();
  const until = minutesUntil(a.date, a.time_slot, now);
  const status: string = a.status;
  const state: TicketState =
    status === "cancelled" ? "cancelled"
      : status === "checked-out" ? "done"
        : status === "no-show" || status === "left-early" ? "missed"
          : until < -180 ? "past"
            : a.date === now.date ? "today" : "upcoming";
  const open = status === "scheduled" && until >= CHANGE_CUTOFF_MINUTES;
  const moves = Number(a.moved_count ?? 0);
  const fee = feesOf(d).find((f) => f.name === a.service);
  return {
    id: a.id as string,
    serial: a.serial_number as number,
    date: a.date as string,
    time: a.time_slot as string,
    state,
    online: a.visit_type === "online",
    video_room: (a.video_room as string | null) ?? null,
    service: (a.service as string) || null,
    fee: typeof a.fee === "number" ? a.fee : fee?.fee ?? null,
    patient: { name: (a.guest_name || p?.name || "") as string, phone: String(a.guest_phone || p?.phone || ""), age: (a.guest_age ?? p?.age ?? null) as number | null, sex: (a.guest_gender ?? p?.gender ?? null) as string | null },
    guest: !a.patient_id,
    canChange: open,
    canMove: open && moves < MAX_MOVES && d.bookings_paused !== true,
    movesLeft: Math.max(0, MAX_MOVES - moves),
    cancelledBy: (a.cancelled_by as string | null) ?? null,
    cancelReason: (a.cancel_reason as string | null) ?? null,
  };
}
export type Ticket = ReturnType<typeof ticketOf>;
