// A patient's video visit, opened from the ticket or the SMS. Works in any
// browser, without an app or an account.
import type { Metadata } from "next";
import { PublicFrame } from "@/components/public/PublicFrame";
import { PatientVideo } from "@/components/video/PatientVideo";
import { clinicNow } from "@/lib/booking/slots";
import { viewerOf } from "@/lib/booking/viewer";
import { brandStyle } from "@/lib/brand";
import { getLang } from "@/lib/i18n-server";
import { has016 } from "@/lib/schema";
import { createServiceClient } from "@/lib/supabase/server";
import { findRoom, patientState } from "@/lib/video/server";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Video visit", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function VideoPage({ params }: { params: Promise<{ room: string }> }) {
  const { room } = await params;
  const db = createServiceClient();
  const [lang, found] = await Promise.all([getLang(), (await has016(db)) ? findRoom(db, room) : null]);
  if (!found) notFound();
  const { a, d, p } = found;
  const viewer = await viewerOf(d.user_id);
  const state = patientState(a);
  const { count } = state === "done" ? await db.from("prescriptions").select("id", { count: "exact", head: true }).eq("appointment_id", a.id) : { count: 0 };
  return (
    <>
      <style>{brandStyle(d.theme_color)}</style>
      <PublicFrame lang={lang} viewer={viewer.frame} next={`/v/${room}`} footer={false}>
        <PatientVideo
          visit={{
            room, state, date: a.date, time: a.time_slot, today: a.date === clinicNow().date,
            patient: a.guest_name || p?.name || "", phone: String(a.guest_phone || p?.phone || ""),
            doctor: { name: d.name, slug: d.slug, phone: d.chamber_phone || d.phone || null },
            // The booking's own link stays out: this page's link can also be sent by the chamber.
            guest: !a.patient_id, rx: !!count,
          }}
        />
      </PublicFrame>
    </>
  );
}
