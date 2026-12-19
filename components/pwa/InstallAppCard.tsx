"use client";
// "Install BookMyDoc" card for Settings and the patient profile.
import { CheckCircle2, Download, Share, SquarePlus, MoreVertical } from "lucide-react";
import { Button } from "@/components/ds";
import { useInstall } from "@/lib/pwa";
import { Logo } from "@/components/Logo";

export function InstallAppCard() {
  const { state, install } = useInstall();

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <Logo size={48} iconOnly />
        <div className="min-w-0 flex-1">
          <h3 className="text-h6 font-semibold text-text-primary">Install BookMyDoc</h3>
          <p className="mt-1 text-body-2 text-text-secondary">Open it from your home screen like an app: full screen, faster, one tap away.</p>

          {state === "installed" && (
            <p className="mt-4 inline-flex items-center gap-2 text-label-3 font-medium text-status-success-base">
              <CheckCircle2 size={18} aria-hidden /> Installed on this device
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
                <span className="font-medium text-text-primary">1.</span> In Safari, tap Share <Share size={16} aria-label="Share" className="text-icon-primary" />
              </li>
              <li className="flex items-center gap-2">
                <span className="font-medium text-text-primary">2.</span> Choose <span className="inline-flex items-center gap-1 font-medium text-text-primary">Add to Home Screen <SquarePlus size={16} aria-hidden /></span>
              </li>
            </ol>
          )}

          {state === "manual" && (
            <p className="mt-4 flex flex-wrap items-center gap-1 text-body-2 text-text-secondary">
              Open your browser menu <MoreVertical size={16} aria-label="menu" className="text-icon-primary" /> and choose
              <span className="font-medium text-text-primary">Install app</span> or <span className="font-medium text-text-primary">Add to Home screen</span>.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
