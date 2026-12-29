// Booking with a doctor (Patient journey 4.2–4.16): day and time, details,
// then check and book. No account needed; signed-in patients can book for
// themselves or someone in their family.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingFlow, type BookPerson } from "@/components/booking/BookingFlow";
import { PageMissing } from "@/components/booking/DoctorPage";
import { PublicFrame } from "@/components/public/PublicFrame";
import { availability } from "@/lib/booking/server";
import { findDoctor, toPublic } from "@/lib/booking/public";
import { isIsoDate } from "@/lib/booking/slots";
import { viewerOf } from "@/lib/booking/viewer";
import { brandStyle } from "@/lib/brand";
import { getLang } from "@/lib/i18n-server";
import { getAccount } from "@/lib/patient/portal";
import { createServiceClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string; time?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await findDoctor((await params).slug);
  return { title: d ? `Book ${d.name}` : "Book a visit", robots: { index: false } };
}

export default async function BookPage({ params, searchParams }: Props) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  const d = await findDoctor(slug);
  if (!d) notFound();
  const svc = createServiceClient();
  const [lang, viewer, open] = await Promise.all([getLang(), viewerOf(d.user_id), availability(svc, d)]);
  if (d.published === false && viewer.kind !== "owner") return <PageMissing lang={lang} />;

  let people: BookPerson[] | null = null;
  if (viewer.kind === "patient") {
    const acc = await getAccount();
    people = acc ? acc.people.map((p) => ({ id: p.id, name: p.name, phone: p.phone, age: p.age, gender: p.gender, self: p.self })) : null;
  }
  const doctor = toPublic(d);
  const initialDate = isIsoDate(q.date) && open.days.some((x) => x.date === q.date && x.free > 0) ? q.date : null;
  const initialTime = initialDate && typeof q.time === "string" && /^\d{1,2}:\d{2} (AM|PM)$/.test(q.time) ? q.time : null;

  return (
    <>
      <style>{brandStyle(d.theme_color)}</style>
      <PublicFrame lang={lang} viewer={viewer.frame} next={`/${slug}/book`} footer>
        <BookingFlow
          doctor={{ id: doctor.id, slug: doctor.slug, name: doctor.name, specialty: doctor.specialty, chamber: doctor.chamber, address: doctor.address, phone: doctor.phone, fees: doctor.fees, online: doctor.online, online_pay: doctor.online_pay }}
          today={open.today}
          days={open.days}
          closed={d.bookings_paused === true ? "paused" : null}
          fullMonths={open.fullMonths}
          people={people}
          initialDate={initialDate}
          initialTime={initialTime}
        />
      </PublicFrame>
    </>
  );
}
