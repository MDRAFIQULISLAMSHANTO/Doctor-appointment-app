// Shown at /doctor until the one-time database update (migration 010) has run.
import Link from "next/link";
import { DatabaseZap } from "lucide-react";
import { FeaturedIcon } from "@/components/ds";
import { Logo } from "@/components/Logo";

export function SetupPending({ name }: { name: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background-secondary px-6">
      <div className="w-full max-w-md rounded-card border border-border-tertiary bg-background-primary p-6 text-center shadow-regular-sm md:p-8">
        <div className="mb-6 flex justify-center"><Logo size={28} /></div>
        <div className="flex justify-center"><FeaturedIcon icon={<DatabaseZap aria-hidden />} color="brand" style="ring" size="lg" /></div>
        <h1 className="mt-5 text-h5 font-semibold text-text-primary">The new workspace is almost ready</h1>
        <p className="mt-2 text-body-2 text-text-secondary">
          Hi {name}. A one-time database update is still pending, so your practice keeps using the classic dashboard for now.
          Nothing is lost: once the update runs, this page opens the new workspace by itself.
        </p>
        <Link href="/admin/dashboard" className="btn btn-md btn-primary mt-6 w-full">Open the classic dashboard</Link>
        <p className="mt-4 text-body-3 text-text-tertiary">For the admin: run supabase/migrations/010_patient_id_workspace.sql in the Supabase SQL Editor.</p>
      </div>
    </main>
  );
}
