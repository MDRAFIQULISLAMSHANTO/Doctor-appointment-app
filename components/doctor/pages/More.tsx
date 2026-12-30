"use client";
// Phones only show four tabs and "More"; everything else lives here.
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronRight, ExternalLink, Globe, LifeBuoy, LogOut, Settings, UserPlus, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LangToggle, useLang } from "@/components/i18n/LangProvider";
import { useDoctor } from "../DoctorContext";

export const MORE_PATHS = ["/doctor/more", "/doctor/page", "/doctor/plan", "/doctor/team", "/doctor/settings", "/doctor/help"];

export function More() {
  const { doctor } = useDoctor();
  const router = useRouter();
  const { t } = useLang();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-h3 font-semibold text-text-primary">{t("More", "আরও")}</h1>
        <LangToggle />
      </div>
      <ul className="overflow-hidden rounded-16 border border-border-tertiary bg-background-primary">
        <Row href="/doctor/page" icon={<Globe />} label={t("My page", "আমার পেজ")} hint={t("What patients see when they book", "বুকিংয়ের সময় রোগীরা যা দেখেন")} />
        <Row href="/doctor/plan" icon={<Wallet />} label={t("Plan", "প্ল্যান")} hint={t("This month's use and paying", "এই মাসের ব্যবহার ও পেমেন্ট")} />
        <Row href="/doctor/team" icon={<UserPlus />} label={t("Assistant", "সহকারী")} hint={t("Let someone run the desk", "অন্য কাউকে ডেস্ক চালাতে দিন")} />
        <Row href="/doctor/settings" icon={<Settings />} label={t("Settings", "সেটিংস")} hint={t("Hours, days off, profile, password", "সময়, ছুটি, প্রোফাইল, পাসওয়ার্ড")} />
        <Row href="/doctor/help" icon={<LifeBuoy />} label={t("Help", "সাহায্য")} hint={t("Call us or ask for a setup call", "ফোন করুন বা সেটআপে সাহায্য নিন")} />
        <Row href={`/${doctor.slug}`} external icon={<ExternalLink />} label={t("Open my page", "আমার পেজ খুলুন")} hint={`bookmydoc.online/${doctor.slug}`} />
      </ul>
      <button type="button" onClick={signOut} className="flex items-center gap-3 rounded-16 border border-border-tertiary bg-background-primary px-4 py-3.5 text-left text-label-2 font-medium text-status-error-dark hover:bg-background-hover">
        <LogOut size={20} aria-hidden /> {t("Sign out", "সাইন আউট")}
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
