// A booking's own page, opened from the SMS or right after booking (Patient
// journey 4.17–4.20, 5.x): the serial, when to come, where, and Move/Cancel.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Ticket } from "@/components/booking/Ticket";
import { PublicFrame } from "@/components/public/PublicFrame";
import { findByToken, ticketOf } from "@/lib/booking/manage";
import { toPublic } from "@/lib/booking/public";
import { weekSchedule } from "@/lib/booking/server";
import { chamberSilentSince } from "@/lib/booking/sync";
import { liveStatus } from "@/lib/booking/status";
import { viewerOf } from "@/lib/booking/viewer";
import { brandStyle } from "@/lib/brand";
import { getLang } from "@/lib/i18n-server";
import { smsConfigured } from "@/lib/sms";
import { has016 } from "@/lib/schema";
import { createServiceClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; moved?: string }> };

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };

export default async function BookingTicket({ params, searchParams }: Props) {
  const [{ token }, q] = await Promise.all([params, searchParams]);
  const db = createServiceClient();
  const found = await findByToken(db, token);
  if (!found) notFound();
  const { a, d, p } = found;
  const ticket = ticketOf(a, d, p);
  const [lang, viewer, week] = await Promise.all([getLang(), viewerOf(d.user_id), weekSchedule(db, d.id)]);
  const [status, silent] = ticket.state === "today" ? await Promise.all([liveStatus(db, d.id, week), chamberSilentSince(db, d.id)]) : [null, null];

  return (
    <>
      <style>{brandStyle(d.theme_color)}</style>
      <PublicFrame lang={lang} viewer={viewer.frame} next={`/b/${token}`}>
        <Ticket
          token={token}
          ticket={ticket}
          doctor={toPublic(d)}
          fresh={q.new === "1"}
          moved={q.moved === "1"}
          smsOn={smsConfigured()}
          serving={status?.kind === "now" ? status.serving : null}
          silentSince={silent}
          videoReady={await has016(db)}
          signedIn={viewer.kind === "patient"}
        />
      </PublicFrame>
    </>
  );
}
