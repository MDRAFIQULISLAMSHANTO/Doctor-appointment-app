// Is the chamber sitting right now? The public page shows it at the top:
// "Seeing patients now, serial 14", "Sits today at 5:00 PM", or the next day.
import "server-only";
import type { createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";
import { closures } from "./server";
import { clinicNow, parseTime, plusDays, sessionsOf, weekday, type DaySchedule } from "./slots";

type Db = ReturnType<typeof createServiceClient>;

export type LiveStatus =
  | { kind: "now"; until: string; serving: number | null }
  | { kind: "later"; at: string }
  | { kind: "next"; date: string; at: string }
  | { kind: "none" };

export async function liveStatus(db: Db, doctorId: string, week: Record<string, DaySchedule>): Promise<LiveStatus> {
  const now = clinicNow();
  const off = await closures(db, doctorId, now.date, plusDays(now.date, 13));
  const sittings = (date: string) => {
    const shut = off.filter((c) => c.date === date);
    if (shut.some((c) => c.session === null)) return [];
    const s = week[weekday(date)];
    return s ? sessionsOf(s).filter((x) => !shut.some((c) => c.session === x.n)) : [];
  };

  const today = sittings(now.date);
  const current = today.find((s) => now.minutes >= parseTime(s.start) && now.minutes < parseTime(s.end));
  if (current) {
    let q = db.from("appointments").select("serial_number").eq("doctor_id", doctorId).eq("date", now.date).eq("status", "in-consultation");
    if (await has012(db)) q = q.eq("session", current.n);
    const { data } = await q.order("serial_number", { ascending: false }).limit(1).maybeSingle();
    return { kind: "now", until: current.end, serving: (data?.serial_number as number | undefined) ?? null };
  }
  const later = today.find((s) => now.minutes < parseTime(s.start));
  if (later) return { kind: "later", at: later.start };
  for (let i = 1; i < 14; i++) {
    const date = plusDays(now.date, i);
    const first = sittings(date)[0];
    if (first) return { kind: "next", date, at: first.start };
  }
  return { kind: "none" };
}
