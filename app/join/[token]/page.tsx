import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { has012 } from "@/lib/schema";
import { hashToken } from "@/lib/staff";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = { title: "Join the desk", robots: { index: false } };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const svc = createServiceClient();
  const ok = /^[A-Za-z0-9_-]{20,64}$/.test(token) && (await has012(svc));
  const { data: invite } = ok
    ? await svc.from("clinic_staff").select("name, phone, status, token_expires, doctors(name)").eq("token_hash", hashToken(token)).in("status", ["invited", "active"]).maybeSingle()
    : { data: null };
  const live = invite && invite.token_expires && new Date(invite.token_expires) > new Date();

  if (!live) {
    return (
      <AuthShell title="This link doesn't work any more" subtitle="It has expired or was already used.">
        <p className="text-body-1 text-text-secondary">Ask the doctor to send you a new link from their Assistant page.</p>
        <p className="mt-6 text-body-2 text-text-secondary">
          Already joined? <Link href="/login?next=/desk" className="font-medium text-text-brand hover:underline">Sign in</Link>
        </p>
      </AuthShell>
    );
  }

  const doc = Array.isArray(invite.doctors) ? invite.doctors[0] : invite.doctors;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <AuthShell
      title={`Run ${doc?.name ?? "the doctor"}'s desk`}
      subtitle={`Hi ${invite.name}. You'll check patients in, take fees and add walk-ins. You won't see prescriptions or notes.`}
    >
      <JoinForm token={token} phone={invite.phone} signedIn={!!user} />
    </AuthShell>
  );
}
