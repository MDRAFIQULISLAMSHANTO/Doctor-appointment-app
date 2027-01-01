import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { Desk } from "@/components/desk/Desk";
import { SignOut } from "@/components/desk/SignOut";
import { createClient } from "@/lib/supabase/server";
import { HOME, roleOf } from "@/lib/auth/identity";
import { doctorOwner, staffOwner } from "@/lib/booking/actor";
import { getDoctor } from "@/lib/doctor/server";
import { getStaff } from "@/lib/staff";

export const metadata: Metadata = { title: "Front desk", robots: { index: false } };

export default async function DeskPage() {
  const s = await getStaff();
  if (s) return <Desk owner={staffOwner(s.staff.id)} />;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/desk");
  const role = await roleOf(user.id, user.email);
  // A doctor can run the desk themselves ("Run the desk myself").
  const doctor = role === "doctor" ? await getDoctor() : null;
  if (doctor) return <Desk owner={doctorOwner(doctor.doctor.id)} />;
  if (role === "super_admin") redirect(HOME[role]);
  return (
    <AuthShell title="No desk on this account" subtitle="Your access ended, or this account was never invited.">
      <p className="text-body-1 text-text-secondary">Ask the doctor to send you a new link from their Assistant page, then open it on this phone.</p>
      <p className="mt-6 text-body-2 text-text-secondary"><SignOut /></p>
    </AuthShell>
  );
}
