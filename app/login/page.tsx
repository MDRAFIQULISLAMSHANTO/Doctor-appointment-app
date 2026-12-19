import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { createClient } from "@/lib/supabase/server";
import { landingFor, roleOf, safeNext } from "@/lib/auth/identity";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  // Already signed in (e.g. opening the installed app): skip the form.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const role = await roleOf(user.id, user.email);
    if (role) {
      const { next } = await searchParams;
      redirect(landingFor(role, safeNext(next)));
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Doctors and patients sign in here."
      footer={
        <div className="space-y-2">
          <p>
            Are you a doctor?{" "}
            <Link href="/admin/register" className="font-medium text-text-brand hover:underline">
              Create your practice
            </Link>
          </p>
          <p>Patients: book from your doctor&apos;s page, then sign in here to see visits and prescriptions.</p>
        </div>
      }
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
