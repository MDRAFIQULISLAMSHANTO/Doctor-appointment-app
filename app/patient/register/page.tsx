import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { PatientSignUp } from "@/components/auth/PatientSignUp";
import { landingFor, roleOf, safeNext } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Create an account" };

type Props = { searchParams: Promise<{ next?: string; redirect?: string }> };

export default async function PatientRegisterPage({ searchParams }: Props) {
  const q = await searchParams;
  const next = safeNext(q.next ?? q.redirect);
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (user) {
    const role = await roleOf(user.id, user.email);
    redirect(role ? landingFor(role, next) : `/patient/complete-profile${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }
  return <AuthShell><PatientSignUp next={next ?? ""} /></AuthShell>;
}
