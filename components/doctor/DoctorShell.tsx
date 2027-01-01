"use client";
// The doctor area frame. A slim icon rail (more room for the consultation),
// a top bar with the one patient search and "New visit", and a phone tab bar.
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, CalendarDays, ExternalLink, Globe, LifeBuoy, LogOut, Menu, Plus, Settings, Stethoscope, UserPlus, Users, Wallet } from "lucide-react";
import { Button, EmptyState, MobileTabBar, isActive, type NavItem } from "@/components/ds";
import { LangToggle, useLang } from "@/components/i18n/LangProvider";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import { SyncBar } from "@/components/offline/SyncBar";
import { useSignOut } from "@/components/offline/useSignOut";
import { start, useOffline } from "@/lib/offline/store";
import { DoctorProvider, type DoctorInfo } from "./DoctorContext";
import { NewVisitModal } from "./NewVisitModal";
import { goTo } from "./workspace/goTo";
import { PatientSearch } from "./PatientSearch";
import { MORE_PATHS } from "./pages/More";

type Item = NavItem & { bn: string };
const NAV: Item[] = [
  { href: "/doctor", label: "Today", bn: "আজ", icon: <Stethoscope />, exact: true },
  { href: "/doctor/appointments", label: "Bookings", bn: "বুকিং", icon: <CalendarDays /> },
  { href: "/doctor/patients", label: "Patients", bn: "রোগী", icon: <Users /> },
  { href: "/doctor/reports", label: "Reports", bn: "রিপোর্ট", icon: <BarChart3 /> },
  { href: "/doctor/page", label: "My page", bn: "আমার পেজ", icon: <Globe /> },
  { href: "/doctor/team", label: "Assistant", bn: "সহকারী", icon: <UserPlus /> },
  { href: "/doctor/plan", label: "Plan", bn: "প্ল্যান", icon: <Wallet /> },
  { href: "/doctor/settings", label: "Settings", bn: "সেটিংস", icon: <Settings /> },
];

/** Phones: four tabs and "More" (which lists the rest). */
const PHONE_NAV: Item[] = [...NAV.slice(0, 4), { href: "/doctor/more", label: "More", bn: "আরও", icon: <Menu /> }];

export function DoctorShell({ doctor, children }: { doctor: DoctorInfo; children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLang();
  const params = useSearchParams();
  const [opened, setNewOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // "/doctor?new=1" (old links, the app shortcut) also opens the walk-in form.
  const newOpen = opened || params.get("new") === "1";

  // "N" anywhere (not while typing) starts a walk-in.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setNewOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { online } = useOffline();
  useEffect(() => start(`d:${doctor.id}`), [doctor.id]);
  const { signOut, dialog } = useSignOut();
  // Without internet only Today works; other screens say so instead of failing to open.
  const [wanted, setWanted] = useState(false);
  const stayed = !online && wanted;
  function onLink(e: MouseEvent<HTMLDivElement>) {
    const a = (e.target as HTMLElement).closest?.("a");
    if (!a || e.ctrlKey || e.metaKey || a.target === "_blank" || !/^\/(doctor|desk)(\/|\?|$)/.test(a.getAttribute("href") ?? "")) return;
    if (online) return setWanted(false);
    e.preventDefault();
    const url = new URL(a.href);
    if (url.pathname !== "/doctor") return setWanted(true);
    setWanted(false);
    if (pathname === "/doctor") goTo(url.pathname + url.search);
    else window.location.href = url.pathname + url.search;
  }

  return (
    <DoctorProvider doctor={doctor}>
      <div className="flex min-h-dvh bg-background-secondary" onClickCapture={onLink}>
        {/* Rail (tablet and up) */}
        <aside className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col items-center border-r border-border-tertiary bg-background-primary py-3 md:flex">
          <Link href="/doctor" aria-label="BookMyDoc, today" className="mb-4 grid size-11 place-items-center">
            <Logo size={32} iconOnly />
          </Link>
          <nav aria-label="Main" className="flex flex-1 flex-col items-center gap-1">
            {NAV.map((item) => {
              const active = isActive(item, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex w-16 flex-col items-center gap-1 rounded-12 py-2 text-tiny font-medium transition-colors",
                    active ? "bg-background-selected text-text-brand" : "text-text-secondary hover:bg-background-hover hover:text-text-primary",
                  )}
                >
                  <span className="flex [&>svg]:size-5" aria-hidden>{item.icon}</span>
                  {t(item.label, item.bn)}
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-col items-center gap-1">
            <Link href="/doctor/help" className="grid size-10 place-items-center rounded-control text-icon-secondary hover:bg-background-hover" title={t("Help", "সাহায্য")} aria-label={t("Help", "সাহায্য")}>
              <LifeBuoy size={18} aria-hidden />
            </Link>
            <a href={`/${doctor.slug}`} target="_blank" rel="noreferrer" className="grid size-10 place-items-center rounded-control text-icon-secondary hover:bg-background-hover" title={t("Your public page", "আপনার পাবলিক পেজ")} aria-label={t("Open your public booking page", "আপনার পাবলিক বুকিং পেজ খুলুন")}>
              <ExternalLink size={18} aria-hidden />
            </a>
            <button type="button" onClick={signOut} className="grid size-10 place-items-center rounded-control text-icon-secondary hover:bg-background-hover hover:text-status-error-dark" title={t("Sign out", "সাইন আউট")} aria-label={t("Sign out", "সাইন আউট")}>
              <LogOut size={18} aria-hidden />
            </button>
            <span className="mt-1 grid size-9 place-items-center rounded-control bg-brand-subtle text-label-4 font-semibold text-text-brand" title={doctor.name} aria-hidden>
              {doctor.name.replace(/^Dr\.?\s*/i, "").trim().charAt(0).toUpperCase()}
            </span>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
          {/* Top bar */}
          <header className="sticky top-0 z-[var(--z-index-sticky)] flex h-14 items-center gap-3 border-b border-border-tertiary bg-background-primary/95 px-3 backdrop-blur md:px-5">
            <Link href="/doctor" className="md:hidden" aria-label="Today">
              <Logo size={28} iconOnly />
            </Link>
            <PatientSearch className="min-w-0 flex-1 md:max-w-xl" />
            <div className="ml-auto flex items-center gap-2">
              <LangToggle className="max-sm:hidden" />
              <Button size="sm" leftIcon={<Plus size={18} aria-hidden />} onClick={() => setNewOpen(true)} className="max-sm:hidden" title="New visit (N)">
                {t("New visit", "নতুন ভিজিট")}
              </Button>
              <Button size="sm" iconOnly label={t("New visit", "নতুন ভিজিট")} leftIcon={<Plus size={18} aria-hidden />} onClick={() => setNewOpen(true)} className="sm:hidden" />
            </div>
          </header>

          <SyncBar doctor className="border-b border-border-tertiary bg-background-primary p-3 md:px-5" />
          <main className="min-w-0 flex-1">
            {stayed && (
              <EmptyState title={t("This screen needs the internet", "এই স্ক্রিনের জন্য ইন্টারনেট লাগবে")}
                description={t("Changes here reach patients or your team at once, so they wait until you're back online.", "এখানকার বদল সাথে সাথে রোগী বা আপনার দলের কাছে যায়, তাই ইন্টারনেট ফেরা পর্যন্ত অপেক্ষা করতে হবে।")}
                primary={<Button onClick={() => { setWanted(false); if (pathname !== "/doctor") window.location.href = "/doctor"; }}>{t("Open Today", "আজকের তালিকা খুলুন")}</Button>} />
            )}
            {/* Kept, not closed: what was being written is still there. */}
            <div hidden={stayed}>{children}</div>
          </main>
        </div>

        <div className="md:hidden">
          <MobileTabBar items={PHONE_NAV.map((i) => ({ ...i, label: t(i.label, i.bn) }))} pathname={MORE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? "/doctor/more" : pathname} />
        </div>
      </div>
      <NewVisitModal
        key={formKey}
        open={newOpen}
        onClose={() => {
          setNewOpen(false);
          setFormKey((k) => k + 1);
          if (params.get("new") === "1") goTo("/doctor", true);
        }}
      />
      {dialog}
    </DoctorProvider>
  );
}
