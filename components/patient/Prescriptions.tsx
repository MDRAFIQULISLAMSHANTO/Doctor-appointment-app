"use client";
// Prescriptions (3.17, 3.25): everyone's in one list with a filter, and one
// prescription to read, print or save as PDF.
import Link from "next/link";
import { ChevronRight, Printer } from "lucide-react";
import { Button, ButtonLink } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { printPrescription } from "@/lib/doctor/printRx";
import { dateOnly, digits } from "@/lib/i18n";
import type { PortalRx } from "@/lib/patient/portal";
import { Back, doctorLine, Fact, medicineCount, Section, Title, to, type Data, type Tab } from "./shared";

export function RxLink({ rx, data }: { rx: PortalRx; data: Data }) {
  const { t, lang } = useLang();
  const p = data.people.find((x) => x.id === rx.patient_id);
  const count = medicineCount(t, (n) => digits(lang, n), rx.medicines.length);
  return (
    <Link href={to("prescriptions", { rx: rx.id })} className="flex items-center justify-between gap-3 border-b border-border-tertiary py-3.5 hover:bg-background-hover">
      <span className="min-w-0">
        <span className="block text-label-1 font-semibold text-text-primary">{dateOnly(lang, rx.date)}</span>
        <span className="block text-body-2 text-text-secondary">{doctorLine(rx.doctor)}</span>
        <span className="block text-body-2 text-text-primary">{p && !p.self ? t(`For ${p.name}. ${count}`, `${p.name}-এর জন্য। ${count}`) : count}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-icon-secondary" aria-hidden />
    </Link>
  );
}

export function Prescriptions({ data, who }: { data: Data; who: string | null }) {
  const { t } = useLang();
  const person = data.people.find((p) => p.id === who);
  const list = person ? data.prescriptions.filter((r) => r.patient_id === person.id) : data.prescriptions;
  const chip = (on: boolean) => cx("inline-flex h-9 items-center rounded-10 border px-3 text-label-3 font-medium", on ? "border-border-brand bg-brand-subtle text-text-brand" : "border-border-tertiary text-text-primary hover:bg-background-hover");
  return (
    <div className="flex max-w-xl flex-col gap-5">
      <Title>{t("Prescriptions", "প্রেসক্রিপশন")}</Title>
      {data.people.length > 1 && (
        <nav aria-label={t("Whose prescriptions", "কার প্রেসক্রিপশন")} className="flex flex-wrap gap-2">
          <Link href={to("prescriptions")} aria-current={!person ? "true" : undefined} className={chip(!person)}>{t("Everyone", "সবার")}</Link>
          {data.people.map((p) => <Link key={p.id} href={to("prescriptions", { who: p.id })} aria-current={person?.id === p.id ? "true" : undefined} className={chip(person?.id === p.id)}>{p.self ? t("You", "আপনার") : p.name}</Link>)}
        </nav>
      )}
      {list.length ? <div>{list.map((rx) => <RxLink key={rx.id} rx={rx} data={data} />)}</div> : <p className="text-body-1 text-text-secondary">{t("No prescriptions yet. When your doctor saves one, it shows here.", "এখনো কোনো প্রেসক্রিপশন নেই। চিকিৎসক রাখলে এখানে দেখাবে।")}</p>}
    </div>
  );
}

export function MedicineList({ rx }: { rx: PortalRx }) {
  const { t } = useLang();
  const coded = rx.medicines.some((m) => /^\s*[\d০-৯½]+\s*\+\s*[\d০-৯½]+\s*\+/.test(m.frequency ?? ""));
  return (
    <Section title={t("Medicines", "ওষুধ")}>
      <ul>
        {rx.medicines.map((m, i) => (
          <li key={i} className="border-b border-border-tertiary py-3">
            <p className="text-label-1 font-semibold text-text-primary">{[m.name, m.dosage].filter(Boolean).join(" ")}</p>
            <p className="text-body-2 text-text-secondary">{[m.frequency, m.instructions, m.duration].filter(Boolean).join(", ")}</p>
          </li>
        ))}
      </ul>
      {coded && <p className="mt-3 text-body-3 text-text-secondary">{t("1+0+1 means one in the morning, none at noon and one at night.", "১+০+১ মানে সকালে একটি, দুপুরে নেই, রাতে একটি।")}</p>}
    </Section>
  );
}

export function RxFacts({ rx, vitals = false }: { rx: PortalRx; vitals?: boolean }) {
  const { t, lang } = useLang();
  const v = rx.vitals ?? {};
  const found = [
    v.bp && t(`Blood pressure ${v.bp}`, `রক্তচাপ ${v.bp}`),
    v.pulse && t(`Pulse ${v.pulse}`, `নাড়ি ${v.pulse}`),
    v.temp && t(`Temperature ${v.temp} °F`, `তাপমাত্রা ${v.temp} °F`),
    v.weight && t(`Weight ${v.weight} kg`, `ওজন ${v.weight} কেজি`),
    v.spo2 && t(`Oxygen ${v.spo2}%`, `অক্সিজেন ${v.spo2}%`),
  ].filter(Boolean).join("\n");
  const rows: [string, string | null][] = [
    [t("Reason for visit", "কেন এসেছেন"), rx.complaints],
    [t("Findings", "পরীক্ষায় পাওয়া"), vitals ? found : null],
    [t("Diagnosis", "রোগ নির্ণয়"), rx.diagnosis],
    [t("Tests to do", "যে পরীক্ষা করাবেন"), rx.investigations],
    [t("Advice", "পরামর্শ"), rx.advice],
    [t("Remarks", "মন্তব্য"), rx.notes],
    [t("Come back on", "আবার আসবেন"), rx.next_appointment_date ? dateOnly(lang, rx.next_appointment_date) : null],
  ];
  return <dl>{rows.filter(([, x]) => x?.trim()).map(([label, x]) => <Fact key={label} label={label}>{x}</Fact>)}</dl>;
}

export function Prescription({ data, id, from }: { data: Data; id: string; from: Tab }) {
  const { t, lang } = useLang();
  const rx = data.prescriptions.find((r) => r.id === id);
  const back = from === "visits" && rx?.appointment_id ? to("visits", { visit: rx.appointment_id }) : to("prescriptions");
  if (!rx) {
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <Back href={to("prescriptions")}>{t("Prescriptions", "প্রেসক্রিপশন")}</Back>
        <Title sub={t("It isn't in your account.", "এটি আপনার অ্যাকাউন্টে নেই।")}>{t("You can't open this prescription", "এই প্রেসক্রিপশন খোলা যাচ্ছে না")}</Title>
      </div>
    );
  }
  const person = data.people.find((p) => p.id === rx.patient_id);
  const d = rx.doctor;
  const print = () =>
    d && person && printPrescription({ ...d, hospital: d.chamber ?? d.hospital }, { id: person.id, patient_code: person.patient_code, name: person.name, phone: person.phone, age: person.age, gender: person.gender }, { ...rx });
  return (
    <div className="flex max-w-xl flex-col gap-7">
      <div>
        <Back href={back}>{from === "visits" ? dateOnly(lang, rx.date) : t("Prescriptions", "প্রেসক্রিপশন")}</Back>
        <div className="mt-2">
          <Title sub={<>{dateOnly(lang, rx.date)}<br />{doctorLine(d)}{person && <><br />{person.self ? person.name : t(`For ${person.name}`, `${person.name}-এর জন্য`)}</>}</>}>{t("Prescription", "প্রেসক্রিপশন")}</Title>
          {rx.edited && <p className="mt-2 text-body-2 text-text-secondary">{t("The doctor corrected this prescription. This is the latest one.", "চিকিৎসক এই প্রেসক্রিপশন সংশোধন করেছেন। এটিই সর্বশেষ।")}</p>}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {d && person && <Button leftIcon={<Printer size={18} aria-hidden />} onClick={print}>{t("Print or save as PDF", "প্রিন্ট বা PDF রাখুন")}</Button>}
          {rx.file_url && <ButtonLink href={rx.file_url} target="_blank" rel="noreferrer" variant="secondary">{t("Open the file", "ফাইল খুলুন")}</ButtonLink>}
        </div>
      </div>
      {rx.medicines.length > 0 && <MedicineList rx={rx} />}
      <Section title={t("About the visit", "ভিজিটের তথ্য")}><RxFacts rx={rx} vitals /></Section>
    </div>
  );
}
