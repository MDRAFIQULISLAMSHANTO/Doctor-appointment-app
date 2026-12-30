// Shared frame for sign-in, sign-up and password screens: logo and language at
// the top, the form in one narrow column (Patient journey 3.1–3.10).
import Link from "next/link";
import type { ReactNode } from "react";
import { LangToggle } from "@/components/i18n/LangProvider";
import { Logo } from "@/components/Logo";

export function AuthShell({ title, subtitle, children, footer }: { title?: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background-primary">
      <header className="border-b border-border-tertiary">
        <div className="mx-auto flex h-16 w-full max-w-[952px] items-center justify-between px-4 md:px-8">
          <Link href="/" className="flex h-11 items-center rounded-8" aria-label="BookMyDoc">
            <Logo size={26} />
          </Link>
          <LangToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[448px] flex-1 px-4 py-8 md:py-14">
        {title && <h1 className="text-h2 font-semibold text-text-primary">{title}</h1>}
        {subtitle && <p className="mt-2 text-body-1 text-text-secondary">{subtitle}</p>}
        <div className={title ? "mt-7" : undefined}>{children}</div>
        {footer && <div className="mt-8 text-body-2 text-text-secondary">{footer}</div>}
      </main>
    </div>
  );
}
