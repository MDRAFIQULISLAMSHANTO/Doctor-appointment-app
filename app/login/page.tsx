import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { createClient } from "@/lib/supabase/server";
import { pick } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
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

  const lang = await getLang();
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const { next: asked } = await searchParams;
  const back = safeNext(asked);
  return (
    <AuthShell
      title={t("Sign in", "সাইন ইন")}
      subtitle={t("One place for patients, doctors and the front desk.", "রোগী, চিকিৎসক ও ফ্রন্ট ডেস্ক, সবার জন্য একই জায়গা।")}
      footer={
        <div className="space-y-2">
          <p>
            {t("Are you a doctor?", "আপনি কি চিকিৎসক?")}{" "}
            <Link href="/admin/register" className="font-medium text-text-brand hover:underline">
              {t("Create your practice", "প্র্যাকটিস খুলুন")}
            </Link>
          </p>
          <p>
            {t("New patient?", "নতুন রোগী?")}{" "}
            <Link href={`/patient/register${back ? `?next=${encodeURIComponent(back)}` : ""}`} className="font-medium text-text-brand hover:underline">
              {t("Create an account", "অ্যাকাউন্ট খুলুন")}
            </Link>
          </p>
          <p>{t("Work at a front desk? Your doctor adds you first, and you get a link.", "ফ্রন্ট ডেস্কে কাজ করেন? চিকিৎসক আগে আপনাকে যোগ করবেন, তারপর লিংক পাবেন।")}</p>
        </div>
      }
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
