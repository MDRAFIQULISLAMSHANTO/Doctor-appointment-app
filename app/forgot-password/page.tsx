import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { codesOn } from "@/lib/auth/phoneCode";
import { pick } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { createServiceClient } from "@/lib/supabase/server";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Reset password" };

export default async function ForgotPasswordPage() {
  const lang = await getLang();
  const smsCodes = await codesOn(createServiceClient());
  return (
    <AuthShell
      title={pick(lang, "Choose a new password", "নতুন পাসওয়ার্ড নিন")}
      subtitle={smsCodes ? pick(lang, "We'll send you a 6-digit code. Enter it with your new password.", "৬ সংখ্যার কোড পাঠাব। সেটি ও নতুন পাসওয়ার্ড লিখুন।") : pick(lang, "We'll email you a 6-digit code. Enter it with your new password.", "ইমেইলে ৬ সংখ্যার কোড পাঠাব। সেটি ও নতুন পাসওয়ার্ড লিখুন।")}
      footer={
        <Link href="/login" className="font-medium text-text-brand hover:underline">
          {pick(lang, "Back to sign in", "সাইন ইনে ফিরুন")}
        </Link>
      }
    >
      <Suspense>
        <ForgotForm smsCodes={smsCodes} />
      </Suspense>
    </AuthShell>
  );
}
