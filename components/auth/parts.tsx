"use client";
// Pieces shared by the sign-up screens.
import { Check } from "lucide-react";
import { Button } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { digits } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export function Steps({ step, of = 2 }: { step: number; of?: number }) {
  const { t, lang } = useLang();
  return (
    <div className="mb-7">
      <p className="text-body-2 text-text-secondary">{t(`Step ${step} of ${of}`, `ধাপ ${digits(lang, step)}/${digits(lang, of)}`)}</p>
      <div className="mt-3 flex items-center gap-2" aria-hidden>
        {Array.from({ length: of }, (_, i) => i + 1).map((n) => (
          <span key={n} className={cx("flex items-center gap-2", n > 1 && "flex-1")}>
            {n > 1 && <span className={cx("h-0.5 flex-1 rounded-full", n <= step ? "bg-brand-base" : "bg-border-tertiary")} />}
            <span className={cx("grid size-7 place-items-center rounded-full text-label-4 font-semibold", n <= step ? "bg-brand-base text-white" : "bg-background-tertiary text-text-secondary")}>{n < step ? <Check size={14} /> : digits(lang, n)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function Or() {
  const { t } = useLang();
  return (
    <div className="flex items-center gap-3 text-body-3 text-text-secondary" aria-hidden>
      <span className="h-px flex-1 bg-border-tertiary" />{t("or", "অথবা")}<span className="h-px flex-1 bg-border-tertiary" />
    </div>
  );
}

/** Google sign-in; the callback checks where it may land. Resolves to false if it couldn't start. */
export async function startGoogle(next: string) {
  const redirectTo = `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  return !error;
}

export function GoogleButton({ onClick, loading }: { onClick: () => void; loading?: boolean }) {
  const { t } = useLang();
  return <Button variant="secondary" size="lg" fullWidth onClick={onClick} loading={loading} leftIcon={<GoogleMark />}>{t("Continue with Google", "Google দিয়ে এগিয়ে যান")}</Button>;
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
