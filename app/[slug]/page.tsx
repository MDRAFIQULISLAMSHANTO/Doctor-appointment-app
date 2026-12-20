// A doctor's public page at bookmydoc.online/<slug>.
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DoctorPage, type PublicDoctor } from "@/components/booking/DoctorPage";
import { availability } from "@/lib/booking/server";
import { isIsoDate } from "@/lib/booking/slots";
import { brandStyle } from "@/lib/brand";
import { createClient, createServiceClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string | string[] }> };

const findDoctor = cache(async (slug: string) => {
  const { data } = await createServiceClient()
    .from("doctors")
    .select("id, user_id, slug, name, specialty, phone, hospital, address, city, bio, photo_url, logo_url, theme_color, services, stats")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  return data;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const d = await findDoctor(slug);
  if (!d) return { title: "Doctor not found" };
  const title = `${d.name}, ${d.specialty}`;
  const description = `Book a visit with ${d.name}${d.hospital ? ` at ${d.hospital}` : ""}${d.city ? `, ${d.city}` : ""}. Choose a time and get your serial number straight away.`;
  return { title, description, alternates: { canonical: `/${d.slug}` }, openGraph: { title, description, url: `/${d.slug}`, type: "profile", ...(d.photo_url ? { images: [d.photo_url] } : {}) } };
}

export default async function DoctorPublicPage({ params, searchParams }: Props) {
  const [{ slug }, { date }] = await Promise.all([params, searchParams]);
  const d = await findDoctor(slug);
  if (!d) notFound();

  const svc = createServiceClient();
  const supabase = await createClient();
  const [open, { data: { user } }] = await Promise.all([availability(svc, d.id), supabase.auth.getUser()]);
  const { data: patient } = user ? await svc.from("patients").select("name").eq("user_id", user.id).maybeSingle() : { data: null };

  const years = Number.parseInt(String(d.stats?.experience ?? ""), 10);
  const doctor: PublicDoctor = {
    id: d.id, slug: d.slug, name: d.name, specialty: d.specialty,
    phone: d.phone || null, hospital: d.hospital || null, address: d.address || null, city: d.city || null, bio: d.bio || null,
    photo_url: d.photo_url || null, logo_url: d.logo_url || null,
    services: Array.isArray(d.services) ? d.services.filter((s: unknown) => typeof s === "string" && s.trim()) : [],
    years: years > 0 ? years : null,
  };

  return (
    <>
      <style>{brandStyle(d.theme_color)}</style>
      <DoctorPage doctor={doctor} week={open.week} days={open.days} today={open.today} blocked={open.blocked} me={patient ? { name: patient.name || "Me" } : null} isOwner={!!user && user.id === d.user_id} initialDate={isIsoDate(date) ? date : undefined} />
    </>
  );
}
