// Moving a booking to another time (Patient journey 5.1–5.7).
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MoveFlow } from "@/components/booking/MoveFlow";
import { PublicFrame } from "@/components/public/PublicFrame";
import { findByToken, ticketOf } from "@/lib/booking/manage";
import { availability } from "@/lib/booking/server";
import { viewerOf } from "@/lib/booking/viewer";
import { brandStyle } from "@/lib/brand";
import { getLang } from "@/lib/i18n-server";
import { createServiceClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Move your booking", robots: { index: false, follow: false } };

export default async function MovePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = createServiceClient();
  const found = await findByToken(db, token);
  if (!found) notFound();
  const { a, d, p } = found;
  const k = ticketOf(a, d, p);
  if (!k.canMove) redirect(`/b/${token}`);
  const [lang, viewer, open] = await Promise.all([getLang(), viewerOf(d.user_id), availability(db, d)]);
  return (
    <>
      <style>{brandStyle(d.theme_color)}</style>
      <PublicFrame lang={lang} viewer={viewer.frame} next={`/b/${token}/move`}>
        <MoveFlow token={token} doctorId={d.id} doctorName={d.name} phone={d.chamber_phone || d.phone || null} current={{ date: k.date, time: k.time, serial: k.serial }} days={open.days} today={open.today} />
      </PublicFrame>
    </>
  );
}
