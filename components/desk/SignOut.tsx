"use client";
import { useLang } from "@/components/i18n/LangProvider";
import { useSignOut } from "@/components/offline/useSignOut";

export function SignOut({ className }: { className?: string }) {
  const { t } = useLang();
  const { signOut, dialog } = useSignOut();
  return (
    <>
      <button type="button" className={className ?? "font-medium text-text-brand hover:underline"} onClick={signOut}>{t("Sign out", "সাইন আউট")}</button>
      {dialog}
    </>
  );
}
