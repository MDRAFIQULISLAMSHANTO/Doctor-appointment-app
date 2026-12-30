"use client";
// The patient account (Patient journey 3.11–3.32): Home, Visits,
// Prescriptions, Family and Account. What is open lives in the address, so
// Back works and a visit can be bookmarked. All data comes from
// /api/patient/*, filtered on the server.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Home as HomeIcon, Pill, User, Users } from "lucide-react";
import { Alert, Button, ButtonLink, Card, SkeletonPattern } from "@/components/ds";
import { LangToggle, useLang } from "@/components/i18n/LangProvider";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import { Account } from "./Account";
import { ChangeNumber } from "./ChangeNumber";
import { AddRecord, Family } from "./Family";
import { Home } from "./Home";
import { Prescription, Prescriptions } from "./Prescriptions";
import { BASE, say, to, type Data, type Tab } from "./shared";
import { VisitPage, Visits } from "./Visits";

const TABS: { value: Tab; en: string; bn: string; icon: React.ReactNode }[] = [
  { value: "home", en: "Home", bn: "হোম", icon: <HomeIcon size={20} aria-hidden /> },
  { value: "visits", en: "Visits", bn: "ভিজিট", icon: <CalendarDays size={20} aria-hidden /> },
  { value: "prescriptions", en: "Prescriptions", bn: "প্রেসক্রিপশন", icon: <Pill size={20} aria-hidden /> },
  { value: "family", en: "Family", bn: "পরিবার", icon: <Users size={20} aria-hidden /> },
  { value: "account", en: "Account", bn: "অ্যাকাউন্ট", icon: <User size={20} aria-hidden /> },
];

export function PatientPortal() {
  const { t, lang } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/patient/portal", { cache: "no-store" });
      if (r.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(BASE + window.location.search)}`);
        return;
      }
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) throw new Error(j?.error ?? "Couldn't load your records.");
      setData(j);
      setError("");
    } catch (e) {
      setError(e instanceof TypeError ? "Check your internet and try again." : (e as Error).message);
    }
  }, [router]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes only after the fetch answers
    void load();
  }, [load]);

  // On the day, keep the line at the chamber fresh while the page is open.
  const watching = !!data?.visits.some((v) => v.date === data.today && ["scheduled", "checked-in", "in-consultation"].includes(v.status));
  useEffect(() => {
    if (!watching) return;
    const tick = () => document.visibilityState === "visible" && void load();
    const timer = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [watching, load]);

  const asked = params.get("tab") as Tab | null;
  const tab: Tab = TABS.some((x) => x.value === asked) ? asked! : "home";
  const visitId = params.get("visit");
  const rxId = params.get("rx");

  function screen(d: Data) {
    const p = { data: d, reload: load };
    if (rxId) return <Prescription {...p} id={rxId} from={tab} />;
    if (tab === "visits") return visitId ? <VisitPage key={visitId} {...p} id={visitId} /> : <Visits {...p} />;
    if (tab === "prescriptions") return <Prescriptions {...p} who={params.get("who")} />;
    if (tab === "family") return params.get("add") ? <AddRecord {...p} /> : <Family {...p} />;
    if (tab === "account") return params.get("change") === "number" ? <ChangeNumber {...p} /> : <Account {...p} />;
    return <Home {...p} />;
  }

  return (
    <div className="min-h-dvh bg-background-primary pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-16">
      <header className="sticky top-0 z-20 border-b border-border-tertiary bg-background-primary">
        <div className="mx-auto flex h-16 max-w-[952px] items-center justify-between gap-3 px-4 md:px-8">
          <Link href="/" aria-label="BookMyDoc" className="flex h-11 items-center rounded-8"><Logo size={26} /></Link>
          <div className="flex items-center gap-1">
            <nav aria-label={t("Your account", "আপনার অ্যাকাউন্ট")} className="hidden items-center gap-1 md:flex">
              {TABS.map((x) => (
                <Link key={x.value} href={to(x.value)} aria-current={tab === x.value ? "page" : undefined} className={cx("flex h-9 items-center rounded-control px-3 text-label-3 font-medium transition-colors", tab === x.value ? "bg-brand-subtle text-text-brand" : "text-text-secondary hover:bg-background-hover hover:text-text-primary")}>
                  {t(x.en, x.bn)}
                </Link>
              ))}
            </nav>
            <LangToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[952px] px-4 py-6 md:px-8 md:py-10">
        {data && error && <Alert className="mb-5" status="warning" title={t("Couldn't refresh. This may be a little old.", "নতুন করে আনা যায়নি। তথ্য একটু পুরোনো হতে পারে।")} />}
        {!data && error ? (
          <Alert status="error" title={t("Couldn't load your records", "আপনার রেকর্ড আনা যায়নি")} description={say(lang, error)} action={<Button size="xs" variant="secondary" onClick={load}>{t("Try again", "আবার চেষ্টা করুন")}</Button>} />
        ) : !data ? (
          <SkeletonPattern />
        ) : data.needsProfile ? (
          <Card title={t("Finish your account", "অ্যাকাউন্ট শেষ করুন")} description={t("Add your name and mobile number to see your visits and prescriptions.", "ভিজিট ও প্রেসক্রিপশন দেখতে আপনার নাম ও মোবাইল নম্বর দিন।")}>
            <div className="mt-4"><ButtonLink href="/patient/complete-profile">{t("Continue", "এগিয়ে যান")}</ButtonLink></div>
          </Card>
        ) : (
          screen(data)
        )}
      </main>

      <nav aria-label={t("Your account", "আপনার অ্যাকাউন্ট")} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border-tertiary bg-background-primary pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map((x) => (
          <Link key={x.value} href={to(x.value)} aria-current={tab === x.value ? "page" : undefined} className={cx("flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-tiny font-medium", tab === x.value ? "text-text-brand" : "text-text-secondary")}>
            {x.icon}
            <span className="max-w-full truncate">{t(x.en, x.bn)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
