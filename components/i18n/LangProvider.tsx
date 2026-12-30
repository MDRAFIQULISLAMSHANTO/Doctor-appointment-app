"use client";
// The screen language for every client screen, plus the button that changes it.
// Changing it keeps whatever was typed: it re-renders in place and refreshes
// the server parts, it doesn't reload the page.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, pick, type Lang } from "@/lib/i18n";
import { cx } from "@/lib/cx";

type Ctx = { lang: Lang; t: (en: string, bn: string) => string; setLang: (l: Lang) => void };
const LangCtx = createContext<Ctx>({ lang: "en", t: (en) => en, setLang: () => {} });

export function LangProvider({ lang: initial, children }: { lang: Lang; children: ReactNode }) {
  const [lang, setState] = useState<Lang>(initial);
  const router = useRouter();
  const setLang = useCallback(
    (l: Lang) => {
      document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = l;
      setState(l);
      router.refresh();
    },
    [router],
  );
  const value = useMemo<Ctx>(() => ({ lang, t: (en, bn) => pick(lang, en, bn), setLang }), [lang, setLang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);

/** One phrase in the screen language, for places that can't call useLang. */
export function T({ en, bn }: { en: string; bn: string }) {
  return <>{useLang().t(en, bn)}</>;
}

/** "বাংলা" in English, "English" in Bangla. The icon shows from tablet up. */
export function LangToggle({ className, iconAlways = false }: { className?: string; iconAlways?: boolean }) {
  const { lang, setLang } = useLang();
  const next: Lang = lang === "bn" ? "en" : "bn";
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      lang={next}
      aria-label={next === "bn" ? "বাংলায় পড়ুন" : "Read in English"}
      className={cx("inline-flex h-11 items-center gap-2 rounded-control px-2 text-label-3 font-medium text-text-secondary hover:bg-background-hover hover:text-text-primary", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/landing/nav-language.svg" alt="" width={20} height={20} className={cx("shrink-0", !iconAlways && "max-md:hidden")} />
      {next === "bn" ? "বাংলা" : "English"}
    </button>
  );
}
