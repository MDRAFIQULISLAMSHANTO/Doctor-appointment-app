"use client";
// The doctor area frame. A slim icon rail (more room for the consultation),
// a top bar with the one patient search and "New visit", and a phone tab bar.
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BarChart3, CalendarDays, ExternalLink, Globe, LifeBuoy, LogOut, Menu, Plus, Settings, Stethoscope, UserPlus, Users, Wallet } from "lucide-react";
import { Button, MobileTabBar, isActive, type NavItem } from "@/components/ds";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import { createClient } from "@/lib/supabase/client";
import { DoctorProvider, type DoctorInfo } from "./DoctorContext";
import { NewVisitModal } from "./NewVisitModal";
import { PatientSearch } from "./PatientSearch";
import { MORE_PATHS } from "./pages/More";

const NAV: NavItem[] = [
  { href: "/doctor", label: "Today", icon: <Stethoscope />, exact: true },
  { href: "/doctor/appointments", label: "Bookings", icon: <CalendarDays /> },
  { href: "/doctor/patients", label: "Patients", icon: <Users /> },
  { href: "/doctor/reports", label: "Reports", icon: <BarChart3 /> },
  { href: "/doctor/page", label: "My page", icon: <Globe /> },
  { href: "/doctor/team", label: "Assistant", icon: <UserPlus /> },
  { href: "/doctor/plan", label: "Plan", icon: <Wallet /> },
  { href: "/doctor/settings", label: "Settings", icon: <Settings /> },
];

/** Phones: four tabs and "More" (which lists the rest). */
const PHONE_NAV: NavItem[] = [...NAV.slice(0, 4), { href: "/doctor/more", label: "More", icon: <Menu /> }];

export function DoctorShell({ doctor, children }: { doctor: DoctorInfo; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const [opened, setNewOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // "/doctor?new=1" (old links, the app shortcut) also opens the walk-in form.
  const newOpen = opened || params.get("new") === "1";

  // "N" anywhere (not while typing) starts a walk-in.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setNewOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <DoctorProvider doctor={doctor}>
      <div className="flex min-h-dvh bg-background-secondary">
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
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-col items-center gap-1">
            <Link href="/doctor/help" className="grid size-10 place-items-center rounded-control text-icon-secondary hover:bg-background-hover" title="Help" aria-label="Help">
              <LifeBuoy size={18} aria-hidden />
            </Link>
            <a href={`/${doctor.slug}`} target="_blank" rel="noreferrer" className="grid size-10 place-items-center rounded-control text-icon-secondary hover:bg-background-hover" title="Your public page" aria-label="Open your public booking page">
              <ExternalLink size={18} aria-hidden />
            </a>
            <button type="button" onClick={signOut} className="grid size-10 place-items-center rounded-control text-icon-secondary hover:bg-background-hover hover:text-status-error-dark" title="Sign out" aria-label="Sign out">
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
              <Button size="sm" leftIcon={<Plus size={18} aria-hidden />} onClick={() => setNewOpen(true)} className="max-sm:hidden" title="New visit (N)">
                New visit
              </Button>
              <Button size="sm" iconOnly label="New visit" leftIcon={<Plus size={18} aria-hidden />} onClick={() => setNewOpen(true)} className="sm:hidden" />
            </div>
          </header>

          <main className="min-w-0 flex-1">{children}</main>
        </div>

        <div className="md:hidden">
          <MobileTabBar items={PHONE_NAV} pathname={MORE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? "/doctor/more" : pathname} />
        </div>
      </div>
      <NewVisitModal
        key={formKey}
        open={newOpen}
        onClose={() => {
          setNewOpen(false);
          setFormKey((k) => k + 1);
          if (params.get("new") === "1") router.replace("/doctor");
        }}
      />
    </DoctorProvider>
  );
}
