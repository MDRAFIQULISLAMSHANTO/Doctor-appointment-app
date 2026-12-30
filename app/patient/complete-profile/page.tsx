// After Google sign-in: the number and details an account needs.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { PatientSignUp } from "@/components/auth/PatientSignUp";
import { landingFor, roleOf, safeNext } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Finish your account" };

export default async function CompleteProfilePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login?next=/patient");
  const role = await roleOf(user.id, user.email);
  if (role) redirect(landingFor(role, next));
  const meta = user.user_metadata as { full_name?: string; name?: string } | undefined;
  return <AuthShell><PatientSignUp next={next ?? ""} google={{ name: meta?.full_name ?? meta?.name ?? "" }} /></AuthShell>;
}
