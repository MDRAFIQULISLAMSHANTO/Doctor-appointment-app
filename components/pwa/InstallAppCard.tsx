"use client";
// t("Install BookMyDoc", "BookMyDoc ইনস্টল করুন") card for Settings and the patient profile.
import { CheckCircle2, Download, Share, SquarePlus, MoreVertical } from "lucide-react";
import { Button } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { useInstall } from "@/lib/pwa";
import { Logo } from "@/components/Logo";

export function InstallAppCard() {
  const { state, install } = useInstall();
  const { t } = useLang();

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <Logo size={48} iconOnly />
        <div className="min-w-0 flex-1">
          <h3 className="text-h6 font-semibold text-text-primary">{t("Install BookMyDoc", "BookMyDoc ইনস্টল করুন")}</h3>
          <p className="mt-1 text-body-2 text-text-secondary">{t("Open it from your home screen like an app: full screen, faster, one tap away.", "হোম স্ক্রিন থেকে অ্যাপের মতো খুলুন: পুরো স্ক্রিনে, দ্রুত, এক চাপে।")}</p>

          {state === "installed" && (
            <p className="mt-4 inline-flex items-center gap-2 text-label-3 font-medium text-status-success-base">
              <CheckCircle2 size={18} aria-hidden /> {t("Installed on this device", "এই ডিভাইসে ইনস্টল আছে")}
            </p>
          )}

          {state === "ready" && (
            <Button className="mt-4" leftIcon={<Download size={18} />} onClick={() => install()}>
              Install app
            </Button>
          )}

          {state === "ios" && (
            <ol className="mt-4 space-y-2 text-body-2 text-text-secondary">
              <li className="flex items-center gap-2">
                <span className="font-medium text-text-primary">{t("1.", "১.")}</span> {t("In Safari, tap Share", "Safari-তে Share চাপুন")} <Share size={16} aria-label="Share" className="text-icon-primary" />
              </li>
              <li className="flex items-center gap-2">
                <span className="font-medium text-text-primary">{t("2.", "২.")}</span> {t("Choose", "বেছে নিন")} <span className="inline-flex items-center gap-1 font-medium text-text-primary">Add to Home Screen <SquarePlus size={16} aria-hidden /></span>
              </li>
            </ol>
          )}

          {state === "manual" && (
            <p className="mt-4 flex flex-wrap items-center gap-1 text-body-2 text-text-secondary">
              {t("Open your browser menu", "ব্রাউজারের মেনু খুলুন")} <MoreVertical size={16} aria-hidden className="text-icon-primary" /> {t("and choose", "আর বেছে নিন")}
              <span className="font-medium text-text-primary">Install app</span> {t("or", "অথবা")} <span className="font-medium text-text-primary">Add to Home screen</span>.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
