import { PublicFrame } from "@/components/public/PublicFrame";
import { pick } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";

export default async function NoVideo() {
  const lang = await getLang();
  return (
    <PublicFrame lang={lang} footer={false}>
      <main className="mx-auto w-full max-w-[480px] px-4 pb-16 pt-10">
        <h1 className="text-h3 font-semibold text-text-primary">{pick(lang, "This video link doesn't work anymore", "এই ভিডিও লিংকটি আর কাজ করে না")}</h1>
        <p className="mt-2 text-body-1 text-text-secondary">{pick(lang, "The booking was moved or cancelled. If you have a newer SMS, open the link in it, or call the chamber.", "বুকিংটি সরানো বা বাতিল হয়েছে। নতুন এসএমএস পেয়ে থাকলে তার লিংকটি খুলুন, বা চেম্বারে ফোন করুন।")}</p>
      </main>
    </PublicFrame>
  );
}
