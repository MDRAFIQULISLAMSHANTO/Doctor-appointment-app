// Shared frame for sign-in, sign-up and password screens: the form on the left,
// a calm product glimpse on the right (desktop only).
import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarCheck2, FileText, Sparkles } from "lucide-react";
import { Logo } from "@/components/Logo";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="w-fit rounded-8" aria-label="BookMyDoc home">
          <Logo size={24} />
        </Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <h1 className="text-h2 font-semibold text-text-primary">{title}</h1>
          {subtitle && <p className="mt-2 text-body-1 text-text-secondary">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-body-2 text-text-secondary">{footer}</div>}
        </div>
        <p className="text-body-3 text-text-tertiary">© {new Date().getFullYear()} BookMyDoc</p>
      </main>
      <aside aria-hidden className="relative hidden overflow-hidden border-l border-border-tertiary bg-background-secondary lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_20%,var(--brand-subtle),transparent_70%)]" />
        <div className="relative flex h-full flex-col justify-center px-14 xl:px-20">
          <p className="text-label-3 font-medium text-text-brand">For doctors and their patients</p>
          <p className="mt-3 max-w-[440px] text-h2 font-semibold text-text-primary">Your whole practice, calm and in one place.</p>
          <ul className="mt-10 grid max-w-[440px] gap-3">
            <Glimpse icon={<CalendarCheck2 />} title="Today's queue" text="Serials, arrivals and the next patient, one tap away." />
            <Glimpse icon={<FileText />} title="Prescriptions in a minute" text="Repeat last visit, Bangla dosing, print on your pad." />
            <Glimpse icon={<Sparkles />} title="AI at your side" text="Suggestions you approve, never automatic." />
          </ul>
        </div>
      </aside>
    </div>
  );
}

function Glimpse({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <li className="flex items-start gap-4 rounded-16 border border-border-tertiary bg-background-primary p-4 shadow-regular-xs">
      <span className="grid size-10 shrink-0 place-items-center rounded-12 bg-brand-subtle text-icon-brand [&>svg]:size-5">{icon}</span>
      <span>
        <span className="block text-label-2 font-semibold text-text-primary">{title}</span>
        <span className="mt-1 block text-body-2 text-text-secondary">{text}</span>
      </span>
    </li>
  );
}
