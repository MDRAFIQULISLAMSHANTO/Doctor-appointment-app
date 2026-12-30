"use client";
import { useRouter } from "next/navigation";
import { useLang } from "@/components/i18n/LangProvider";
import { createClient } from "@/lib/supabase/client";

export function SignOut({ className }: { className?: string }) {
  const router = useRouter();
  const { t } = useLang();
  return (
    <button
      type="button"
      className={className ?? "font-medium text-text-brand hover:underline"}
      onClick={async () => { await createClient().auth.signOut(); router.replace("/login"); router.refresh(); }}
    >
      {t("Sign out", "সাইন আউট")}
    </button>
  );
}
