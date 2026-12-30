"use client";
// Home (3.11): the Patient ID to show at the desk, the next visit, doctors to
// book again and the latest prescription.
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ButtonLink } from "@/components/ds";
import { Barcode } from "@/components/doctor/Barcode";
import { useLang } from "@/components/i18n/LangProvider";
import { digits } from "@/lib/i18n";
import { RxLink } from "./Prescriptions";
import { calledOff, isLive, linkClass, Section, Title, to, type Data } from "./shared";
import { byTime, VisitCard } from "./Visits";

export function Home({ data, reload }: { data: Data; reload: () => void }) {
  const { t, lang } = useLang();
  const me = data.people.find((p) => p.self);
  const next = data.visits.filter((v) => isLive(v, data.today) || calledOff(v, data.today)).sort(byTime);
  const doctors = [...new Map(data.visits.filter((v) => v.doctor).map((v) => [v.doctor!.id, v.doctor!])).values()].slice(0, 5);
  const latest = data.prescriptions[0];
  const h = data.health;
  const unfinished = h && !h.allergies && !h.recorded.length && !h.conditions && !h.no_conditions;

  const card = me?.patient_code && (
    <section aria-label={t("Your Patient ID", "আপনার রোগী আইডি")} className="h-fit rounded-20 bg-brand-subtle p-5">
      <p className="text-body-2 text-text-secondary">{t("Your Patient ID", "আপনার রোগী আইডি")}</p>
      <p className="mt-0.5 text-h3 font-semibold tracking-wide text-text-brand">{me.patient_code}</p>
      <div className="mt-3 flex justify-center overflow-hidden rounded-12 bg-white px-4 py-3"><Barcode value={me.patient_code} height={48} width={1.8} /></div>
      <p className="mt-3 text-body-2 text-text-secondary">{t("Show it at the front desk. It stays the same, even if your number changes.", "ফ্রন্ট ডেস্কে এটি দেখান। মোবাইল নম্বর বদলালেও এটি একই থাকে।")}</p>
    </section>
  );

  return (
    <div className="flex flex-col gap-8">
      <Title>{me ? t(`Hello, ${me.name}`, `স্বাগতম, ${me.name}`) : t("Your account", "আপনার অ্যাকাউন্ট")}</Title>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="md:order-2">{card}</div>
        <div className="flex min-w-0 flex-col gap-8">
          <Section title={t("Next visit", "পরের ভিজিট")} action={next.length > 1 && <Link href={to("visits")} className={linkClass}>{t(`See all ${next.length}`, `সব ${digits(lang, next.length)}টি দেখুন`)}</Link>}>
            {next.length ? (
              <VisitCard v={next[0]} data={data} reload={reload} />
            ) : (
              <p className="rounded-16 border border-dashed border-border-secondary p-5 text-body-2 text-text-secondary">
                {doctors.length ? t("No visit booked. Book again with a doctor below.", "কোনো বুকিং নেই। নিচের চিকিৎসকের কাছে আবার বুক করতে পারেন।") : t("No visit booked. Open your doctor's page to book, and it shows here.", "কোনো বুকিং নেই। চিকিৎসকের পেজ থেকে বুক করলে এখানে দেখাবে।")}
              </p>
            )}
          </Section>

          {doctors.length > 0 && (
            <Section title={t("Your doctors", "আপনার চিকিৎসক")}>
              <ul>
                {doctors.map((d) => (
                  <li key={d.id} className="flex min-h-16 items-center justify-between gap-3 border-b border-border-tertiary py-3">
                    <div className="min-w-0">
                      <p className="text-label-1 font-semibold text-text-primary">{d.name}</p>
                      {d.specialty && <p className="text-body-2 text-text-secondary">{d.specialty}</p>}
                    </div>
                    {d.bookable && <ButtonLink href={`/${d.slug}/book`} size="sm">{t("Book", "বুক করুন")}</ButtonLink>}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {latest && (
            <Section title={t("Latest prescription", "সর্বশেষ প্রেসক্রিপশন")} action={data.prescriptions.length > 1 && <Link href={to("prescriptions")} className={linkClass}>{t("See all", "সব দেখুন")}</Link>}>
              <RxLink rx={latest} data={data} />
            </Section>
          )}

          {unfinished && (
            <Link href={to("account", { edit: "health" })} className="flex items-center justify-between gap-3 rounded-16 border border-border-tertiary p-4 hover:bg-background-hover">
              <span>
                <span className="block text-label-1 font-semibold text-text-primary">{t("Finish your profile", "প্রোফাইল শেষ করুন")}</span>
                <span className="block text-body-2 text-text-secondary">{t("Add your allergies and long-term conditions, so your doctor sees them.", "অ্যালার্জি ও দীর্ঘদিনের রোগ লিখুন, যাতে চিকিৎসক দেখতে পান।")}</span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-icon-secondary" aria-hidden />
            </Link>
          )}

          {!data.visits.length && !latest && data.canAdd && (
            <p className="text-body-2 text-text-secondary">
              {t("Been to a BookMyDoc doctor before?", "আগে BookMyDoc-এর চিকিৎসক দেখিয়েছেন?")}{" "}
              <Link href={to("family", { add: "1" })} className="font-medium text-text-brand underline">{t("Add your visits with the code on your prescription", "প্রেসক্রিপশনের কোড দিয়ে ভিজিট যোগ করুন")}</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
