import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleOf } from "@/lib/auth/identity";
import { feesOf } from "@/lib/fees";
import { has012 } from "@/lib/schema";
import { getDoctor, schemaReady } from "@/lib/doctor/server";
import { DoctorShell } from "@/components/doctor/DoctorShell";
import type { DoctorInfo } from "@/components/doctor/DoctorContext";
import { SetupPending } from "@/components/doctor/SetupPending";

export const metadata: Metadata = { title: "Doctor", robots: { index: false } };

export default async function DoctorLayout({ children }: { children: ReactNode }) {
  const ctx = await getDoctor();
  if (!ctx) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login?next=/doctor");
    redirect((await roleOf(user.id, user.email)) === "staff" ? "/desk" : "/patient");
  }
  const d = ctx.doctor;
  if (!(await schemaReady(ctx.svc))) return <SetupPending name={d.name} />;
  const doctor: DoctorInfo = {
    id: d.id,
    name: d.name,
    slug: d.slug,
    specialty: d.specialty,
    email: d.email ?? null,
    phone: d.phone ?? null,
    hospital: d.hospital ?? null,
    address: d.address ?? null,
    city: d.city ?? null,
    bio: d.bio ?? null,
    currency: d.currency ?? null,
    theme_color: d.theme_color ?? null,
    photo_url: d.photo_url ?? null,
    plan: d.plan ?? null,
    sms_language: d.sms_language === "bn" ? "bn" : "en",
    left_at: d.left_at ?? null,
    fees: feesOf(d as Record<string, unknown>),
    full: await has012(ctx.svc),
  };
  return (
    <Suspense>
      <DoctorShell doctor={doctor}>{children}</DoctorShell>
    </Suspense>
  );
}
