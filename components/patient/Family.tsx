"use client";
// Family (3.20–3.24): people whose records open in this account, added with
// the Patient ID and portal code printed on a prescription.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { Alert, Button, ButtonLink, Modal, TextInput, useToast } from "@/components/ds";
import { Barcode } from "@/components/doctor/Barcode";
import { useLang } from "@/components/i18n/LangProvider";
import { ageSexLabel, dateOnly, digits } from "@/lib/i18n";
import type { PortalPerson } from "@/lib/patient/portal";
import { ApiError, Back, say, send, Title, to, type Data } from "./shared";

export function Family({ data, reload }: { data: Data; reload: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [removing, setRemoving] = useState<PortalPerson | null>(null);
  const [busy, setBusy] = useState(false);
  const people = data.people.filter((p) => !p.self);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await send(`/api/patient/records?id=${encodeURIComponent(removing.id)}`, "DELETE");
      show({ status: "success", title: t(`${removing.name} removed`, `${removing.name}-কে সরানো হয়েছে`) });
      setRemoving(null);
      reload();
    } catch (e) {
      show({ status: "error", title: say(lang, (e as Error).message) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-5">
      <Title sub={t("See the prescriptions of a parent, a child or anyone who doesn't use BookMyDoc themselves.", "মা-বাবা, সন্তান বা যিনি নিজে BookMyDoc ব্যবহার করেন না, তাঁদের প্রেসক্রিপশন দেখুন।")}>{t("Family", "পরিবার")}</Title>
      {people.map((p) => {
        const done = data.visits.filter((v) => v.patient_id === p.id && v.status === "checked-out");
        const last = done.map((v) => v.date).sort().at(-1);
        return (
          <section key={p.id} aria-label={p.name} className="rounded-20 border border-border-tertiary p-5">
            <h2 className="text-label-1 font-semibold text-text-primary">{p.name}</h2>
            <p className="text-body-2 text-text-secondary">{[ageSexLabel(lang, p.age, p.gender), p.patient_code && t(`Patient ID ${p.patient_code}`, `আইডি ${p.patient_code}`)].filter(Boolean).join(lang === "bn" ? "। " : ". ")}</p>
            <p className="mt-1.5 text-body-2 text-text-primary">
              {last ? t(`${done.length} visit${done.length === 1 ? "" : "s"}, last on ${dateOnly(lang, last)}`, `${digits(lang, done.length)}টি ভিজিট, সর্বশেষ ${dateOnly(lang, last)}`) : t("No visits yet", "এখনো কোনো ভিজিট নেই")}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ButtonLink size="sm" variant="secondary" href={to("prescriptions", { who: p.id })}>{t("See prescriptions", "প্রেসক্রিপশন দেখুন")}</ButtonLink>
              <Button size="sm" variant="ghost" onClick={() => setRemoving(p)}>{t("Remove", "সরান")}</Button>
            </div>
          </section>
        );
      })}
      {data.canAdd ? (
        <ButtonLink className="w-full md:w-fit" href={to("family", { add: "1" })} leftIcon={<UserPlus size={18} aria-hidden />}>{t("Add a record", "রেকর্ড যোগ করুন")}</ButtonLink>
      ) : (
        <p className="text-body-2 text-text-secondary">{t("Adding records opens soon.", "রেকর্ড যোগ করা শিগগিরই চালু হবে।")}</p>
      )}

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        type="destructive"
        title={t(`Remove ${removing?.name ?? ""}?`, `${removing?.name ?? ""}-কে সরাবেন?`)}
        description={t("You won't see their visits and prescriptions anymore. To add them again, you need a new prescription, because the old code stops working.", "তাঁর ভিজিট ও প্রেসক্রিপশন আর দেখা যাবে না। আবার যোগ করতে নতুন প্রেসক্রিপশন লাগবে, কারণ পুরোনো কোড আর কাজ করবে না।")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>{t("Keep", "রাখুন")}</Button>
            <Button variant="destructive" loading={busy} onClick={remove}>{t("Remove", "সরান")}</Button>
          </>
        }
      />
    </div>
  );
}

export function AddRecord({ data, reload }: { data: Data; reload: () => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const router = useRouter();
  const [id, setId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [locked, setLocked] = useState(false);

  async function add() {
    setBusy(true);
    setErr("");
    try {
      await send("/api/patient/records", "POST", { patient_code: id, portal_code: code });
      show({ status: "success", title: t("Record added", "রেকর্ড যোগ হয়েছে") });
      reload();
      router.replace(to("family"));
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) setLocked(true);
      else setErr(say(lang, (e as Error).message));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Back href={to("family")}>{t("Family", "পরিবার")}</Back>
        <div className="mt-2"><Title sub={t("For someone in your family, or for your own visits from before you had an account.", "পরিবারের কারও জন্য, বা অ্যাকাউন্ট খোলার আগের আপনার নিজের ভিজিটের জন্য।")}>{t("Add a record", "রেকর্ড যোগ করুন")}</Title></div>
      </div>
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
        {locked ? (
          <Alert status="error" title={t("Too many wrong codes", "অনেকবার ভুল কোড দেওয়া হয়েছে")} description={t("Try again in an hour. If the print is hard to read, ask the chamber to print the prescription again.", "এক ঘণ্টা পরে আবার চেষ্টা করুন। লেখা পড়তে কষ্ট হলে চেম্বারকে আবার প্রিন্ট করে দিতে বলুন।")} />
        ) : !data.canAdd ? (
          <p className="text-body-1 text-text-secondary">{t("Adding records opens soon.", "রেকর্ড যোগ করা শিগগিরই চালু হবে।")}</p>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
            <TextInput label={t("Patient ID", "রোগীর আইডি")} value={id} onChange={(e) => setId(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <TextInput label={t("Portal code", "পোর্টাল কোড")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" spellCheck={false} hint={t("10 letters and numbers. It works once.", "১০টি অক্ষর ও সংখ্যা। একবারই কাজ করে।")} />
            {err && <Alert status="error" title={err} live="assertive" />}
            <Button htmlType="submit" size="lg" fullWidth loading={busy} disabled={!id.trim() || !code.trim()}>{t("Add record", "রেকর্ড যোগ করুন")}</Button>
          </form>
        )}
        <aside className="rounded-20 bg-background-secondary p-5">
          <h2 className="text-label-1 font-semibold text-text-primary">{t("Where to find them", "কোথায় পাবেন")}</h2>
          <p className="mt-1 text-body-2 text-text-secondary">{t("At the bottom of the printed prescription, like this example.", "ছাপা প্রেসক্রিপশনের নিচে, এই নমুনার মতো।")}</p>
          <div className="mt-3 rounded-12 border border-border-tertiary bg-white p-4 text-body-3 text-neutral-900">
            <Barcode value="P123456" height={36} width={1.3} />
            <p className="mt-2">Patient ID <b>P123456</b></p>
            <p>Portal code <b>AB3CD EF4GH</b></p>
          </div>
          <p className="mt-3 text-body-2 text-text-secondary">{t("Lost the paper? The chamber can print it again.", "কাগজ হারিয়ে গেছে? চেম্বার আবার প্রিন্ট করে দিতে পারবে।")}</p>
        </aside>
      </div>
    </div>
  );
}
