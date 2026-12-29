// The frame of every page patients open without signing in: the BookMyDoc
// logo, the language button and Sign in (or My visits), and "Booking by
// BookMyDoc" at the bottom (Patient journey 1.31, 4.x).
import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LangToggle } from "@/components/i18n/LangProvider";
import { pick, type Lang } from "@/lib/i18n";
import { cx } from "@/lib/cx";

export type Viewer = "guest" | "patient" | "doctor";

export function PublicFrame({ lang, viewer = "guest", next, children, footer = true, wide = true }: { lang: Lang; viewer?: Viewer; next?: string; children: ReactNode; footer?: boolean; wide?: boolean }) {
  const account =
    viewer === "doctor"
      ? { href: "/doctor", label: pick(lang, "Open my workspace", "আমার ওয়ার্কস্পেস") }
      : viewer === "patient"
        ? { href: "/patient", label: pick(lang, "My visits", "আমার ভিজিট") }
        : { href: `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`, label: pick(lang, "Sign in", "সাইন ইন") };
  return (
    <div className="flex min-h-dvh flex-col bg-background-primary">
      <header className="border-b border-border-tertiary bg-background-primary">
        <div className={cx("mx-auto flex h-16 w-full items-center justify-between gap-3 px-4 md:px-8", wide ? "max-w-[952px]" : "max-w-[528px] md:max-w-[952px]")}>
          <Link href="/" aria-label="BookMyDoc home" className="flex h-11 items-center rounded-8">
            <Logo size={27.8906} />
          </Link>
          <div className="flex items-center gap-3">
            <LangToggle />
            <Link href={account.href} className="flex h-11 items-center rounded-4 text-label-3 font-medium text-text-brand hover:underline">
              {account.label}
            </Link>
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      {footer && (
        <footer className="border-t border-border-tertiary px-4 py-6">
          <Link href="/" className="mx-auto flex w-fit items-center gap-2 text-body-2 text-text-secondary">
            {pick(lang, "Booking by", "বুকিং সেবা")}
            <Logo size={20.047} />
          </Link>
        </footer>
      )}
    </div>
  );
}
