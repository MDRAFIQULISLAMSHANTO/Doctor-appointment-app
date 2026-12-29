"use client";
// Phones only show four tabs and "More"; everything else lives here.
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronRight, ExternalLink, Globe, LifeBuoy, LogOut, Settings, UserPlus, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useDoctor } from "../DoctorContext";

export const MORE_PATHS = ["/doctor/more", "/doctor/page", "/doctor/plan", "/doctor/team", "/doctor/settings", "/doctor/help"];

export function More() {
  const { doctor } = useDoctor();
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-5">
      <h1 className="text-h3 font-semibold text-text-primary">More</h1>
      <ul className="overflow-hidden rounded-16 border border-border-tertiary bg-background-primary">
        <Row href="/doctor/page" icon={<Globe />} label="My page" hint="What patients see when they book" />
        <Row href="/doctor/plan" icon={<Wallet />} label="Plan" hint="This month's use and paying" />
        <Row href="/doctor/team" icon={<UserPlus />} label="Assistant" hint="Let someone run the desk" />
        <Row href="/doctor/settings" icon={<Settings />} label="Settings" hint="Hours, days off, profile, password" />
        <Row href="/doctor/help" icon={<LifeBuoy />} label="Help" hint="Call us or ask for a setup call" />
        <Row href={`/${doctor.slug}`} external icon={<ExternalLink />} label="Open my page" hint={`bookmydoc.online/${doctor.slug}`} />
      </ul>
      <button type="button" onClick={signOut} className="flex items-center gap-3 rounded-16 border border-border-tertiary bg-background-primary px-4 py-3.5 text-left text-label-2 font-medium text-status-error-dark hover:bg-background-hover">
        <LogOut size={20} aria-hidden /> Sign out
      </button>
    </div>
  );
}

function Row({ href, icon, label, hint, external }: { href: string; icon: ReactNode; label: string; hint: string; external?: boolean }) {
  const inner = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-10 bg-background-secondary text-icon-secondary [&>svg]:size-5" aria-hidden>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-label-2 font-medium text-text-primary">{label}</span>
        <span className="truncate text-body-3 text-text-secondary">{hint}</span>
      </span>
      <ChevronRight size={18} className="text-icon-tertiary" aria-hidden />
    </>
  );
  const cls = "flex items-center gap-3 px-4 py-3 hover:bg-background-hover";
  return (
    <li className="border-t border-border-tertiary first:border-t-0">
      {external ? <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a> : <Link href={href} className={cls}>{inner}</Link>}
    </li>
  );
}
