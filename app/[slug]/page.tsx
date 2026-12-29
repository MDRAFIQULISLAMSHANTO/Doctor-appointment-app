// A doctor's public page at bookmydoc.online/<slug>.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DoctorPage, PageMissing } from "@/components/booking/DoctorPage";
import { availability } from "@/lib/booking/server";
import { findDoctor, toPublic } from "@/lib/booking/public";
import { liveStatus } from "@/lib/booking/status";
import { viewerOf } from "@/lib/booking/viewer";
import { brandStyle } from "@/lib/brand";
import { getLang } from "@/lib/i18n-server";
import { createServiceClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const d = await findDoctor(slug);
  if (!d || d.published === false) return { title: "Page not available", robots: { index: false } };
  const p = toPublic(d);
  const title = `${p.name}, ${p.specialty}`;
  const description = `Book a visit with ${p.name}${p.chamber ? ` at ${p.chamber}` : ""}${p.address ? `, ${p.address}` : ""}. Choose a time and get your serial number straight away.`;
  return { title, description, alternates: { canonical: `/${p.slug}` }, openGraph: { title, description, url: `/${p.slug}`, type: "profile", ...(p.photo_url ? { images: [p.photo_url] } : {}) } };
}

export default async function DoctorPublicPage({ params }: Props) {
  const { slug } = await params;
  const d = await findDoctor(slug);
  if (!d) notFound();
  const svc = createServiceClient();
  const [lang, viewer, open] = await Promise.all([getLang(), viewerOf(d.user_id), availability(svc, d)]);
  const owner = viewer.kind === "owner";

  // 1.34: a page the doctor hasn't published is only shown to the doctor.
  if (d.published === false && !owner) return <PageMissing lang={lang} />;
  const status = await liveStatus(svc, d.id, open.week);

  return (
    <>
      <style>{brandStyle(d.theme_color)}</style>
      <DoctorPage
        lang={lang}
        doctor={toPublic(d)}
        week={open.week}
        days={open.days}
        today={open.today}
        status={status}
        viewer={viewer.frame}
        owner={owner}
        paused={d.bookings_paused === true}
        unpublished={d.published === false}
      />
    </>
  );
}
