"use client";
// Signing out removes what is kept on the device, so work that hasn't been
// sent is never dropped without asking (Figma 11.10).
import { useState } from "react";
import { Alert, Button, Modal } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { digits } from "@/lib/i18n";
import { drafts, tryNow, useOffline, wipe } from "@/lib/offline/store";
import { createClient } from "@/lib/supabase/client";

export function useSignOut() {
  const { t, lang } = useLang();
  const s = useOffline();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = s.queue.length;

  async function leave() {
    setBusy(true);
    const { error } = await createClient().auth.signOut();
    if (error && !s.online) return setBusy(false);
    await wipe();
    window.location.replace("/login");
  }
  const [unfinished, setUnfinished] = useState(0);
  const signOut = () => {
    const d = drafts().length;
    setUnfinished(d);
    if (n || d || !s.online) setAsk(true);
    else void leave();
  };
  const onlyDrafts = !n && s.online;

  const dialog = ask ? (
    <Modal open onClose={() => setAsk(false)}
      title={onlyDrafts ? t("Some prescriptions aren't saved", "কিছু প্রেসক্রিপশন রাখা হয়নি") : n ? t("Some work isn't synced yet", "কিছু কাজ এখনও পাঠানো হয়নি") : t("You need the internet to sign out", "সাইন আউট করতে ইন্টারনেট লাগবে")}
      description={onlyDrafts ? t(`${unfinished} unfinished prescription${unfinished === 1 ? " is" : "s are"} only on this device. Signing out removes ${unfinished === 1 ? "it" : "them"}.`, `${digits(lang, unfinished)}টি অসমাপ্ত প্রেসক্রিপশন শুধু এই ডিভাইসে আছে। সাইন আউট করলে মুছে যাবে।`) : n ? t(`${n} change${n === 1 ? " is" : "s are"} only on this device. Signing out removes ${n === 1 ? "it" : "them"}.`, `${digits(lang, n)}টি বদল শুধু এই ডিভাইসে আছে। সাইন আউট করলে মুছে যাবে।`) : t("Your account stays open on this device until you're back online.", "ইন্টারনেট না ফেরা পর্যন্ত এই ডিভাইসে আপনার অ্যাকাউন্ট খোলা থাকবে।")}
      footer={<>
        {n > 0 && s.online && <Button variant="secondary" loading={busy} onClick={leave}>{t("Sign out and lose it", "বাদ দিয়ে সাইন আউট")}</Button>}
        {n > 0 && s.online && <Button onClick={async () => { await tryNow(); setAsk(false); }}>{t("Sync first", "আগে পাঠান")}</Button>}
        {onlyDrafts && <Button variant="secondary" loading={busy} onClick={leave}>{t("Sign out and lose it", "বাদ দিয়ে সাইন আউট")}</Button>}
        {(!n || !s.online) && <Button onClick={() => setAsk(false)}>{t("Stay signed in", "সাইন ইন থাকুন")}</Button>}
      </>}>
      {n > 0 && !s.online && <Alert status="information" title={t("Sign out when the internet is back. It syncs by itself first.", "ইন্টারনেট ফিরলে সাইন আউট করুন। তার আগে সব নিজে থেকে যাবে।")} />}
    </Modal>
  ) : null;
  return { signOut, dialog };
}
