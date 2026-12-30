"use client";
// Account (3.26–3.29b): details, health details, how they sign in, language.
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LogOut } from "lucide-react";
import { Alert, Button, ButtonLink, Checkbox, Modal, SegmentedControl, Select, TextArea, TextInput, useToast } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { useLang } from "@/components/i18n/LangProvider";
import { InstallAppCard } from "@/components/pwa/InstallAppCard";
import { digits, phoneText, sexLabel } from "@/lib/i18n";
import { Fact, say, Section, send, Title, to, type Data } from "./shared";

type Open = "details" | "health" | "email" | "password" | null;
type Email = { email: string | null; pending: string | null };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Account({ data, reload }: { data: Data; reload: () => void }) {
  const { t, lang, setLang } = useLang();
  const { show } = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState<Open>(params.get("edit") === "health" && data.health ? "health" : null);
  const [mail, setMail] = useState<Email | null>(null);
  const [sms, setSms] = useState<string>(data.smsLanguage || lang);
  const [leaving, setLeaving] = useState(false);
  const me = data.people.find((p) => p.self)!;
  const h = data.health;

  useEffect(() => {
    let live = true;
    fetch("/api/auth/email")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && j && setMail({ email: j.email ?? null, pending: j.pending ?? null }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  function close() {
    setOpen(null);
    if (params.get("edit")) router.replace(to("account"));
  }
  const saved = (title: string) => {
    show({ status: "success", title });
    close();
    reload();
  };

  async function saveSms(v: string) {
    const before = sms;
    setSms(v);
    try {
      await send("/api/patient/profile", "PATCH", { sms_language: v });
      show({ status: "success", title: t("Saved", "রাখা হয়েছে") });
    } catch (e) {
      setSms(before);
      show({ status: "error", title: say(lang, (e as Error).message) });
    }
  }

  async function signOut() {
    setLeaving(true);
    try {
      await send("/api/auth/logout", "POST");
      router.replace("/login");
      router.refresh();
    } catch (e) {
      show({ status: "error", title: say(lang, (e as Error).message) });
      setLeaving(false);
    }
  }

  const edit = (what: Open) => <Button size="sm" variant="secondary" onClick={() => setOpen(what)}>{t("Edit", "বদলান")}</Button>;
  const segments = [{ value: "bn", label: "বাংলা" }, { value: "en", label: "English" }];

  return (
    <div className="flex max-w-xl flex-col gap-9">
      <Title>{t("Account", "অ্যাকাউন্ট")}</Title>

      <Section title={t("Your details", "আপনার তথ্য")} action={edit("details")}>
        <dl>
          <Fact label={t("Name", "নাম")}>{me.name}</Fact>
          <Fact label={t("Age", "বয়স")}>{me.age !== null ? digits(lang, me.age) : t("Not added yet", "এখনো দেওয়া হয়নি")}</Fact>
          <Fact label={t("Sex", "লিঙ্গ")}>{me.gender ? cap(sexLabel(lang, me.gender)) : t("Not added yet", "এখনো দেওয়া হয়নি")}</Fact>
          {me.patient_code && <Fact label={t("Patient ID", "রোগী আইডি")}>{me.patient_code}</Fact>}
        </dl>
      </Section>

      {h && (
        <Section title={t("Health details", "স্বাস্থ্যের তথ্য")} action={edit("health")}>
          <p className="-mt-2 text-body-2 text-text-secondary">{t("Doctors you book can see these.", "আপনি যে চিকিৎসকের কাছে বুক করেন তিনি এগুলো দেখতে পান।")}</p>
          <dl>
            <Fact label={t("Allergies", "অ্যালার্জি")}>
              {[...h.recorded.map((r) => r.allergies), h.allergies].filter(Boolean).join("\n") || t("Not added yet", "এখনো দেওয়া হয়নি")}
              {h.recorded.map((r, i) => <span key={i} className="block text-body-3 text-text-secondary">{t(`${r.allergies}: recorded by ${r.doctor || "your doctor"}`, `${r.allergies}: ${r.doctor || "চিকিৎসক"} লিখেছেন`)}</span>)}
            </Fact>
            <Fact label={t("Long-term conditions", "দীর্ঘদিনের রোগ")}>{h.no_conditions ? t("None that I know of", "জানামতে নেই") : h.conditions || t("Not added yet", "এখনো দেওয়া হয়নি")}</Fact>
          </dl>
        </Section>
      )}

      <Section title={t("Sign-in details", "সাইন ইনের তথ্য")}>
        <p className="-mt-2 text-body-2 text-text-secondary">{t("Sign in with your number or your email.", "মোবাইল নম্বর বা ইমেইল দিয়ে সাইন ইন করুন।")}</p>
        <dl>
          <Fact label={t("Mobile number", "মোবাইল নম্বর")} action={<ButtonLink size="sm" variant="secondary" href={to("account", { change: "number" })}>{t("Change", "বদলান")}</ButtonLink>}>{phoneText(me.phone)}</Fact>
          <Fact label={t("Email", "ইমেইল")} action={<Button size="sm" variant="secondary" onClick={() => setOpen("email")}>{mail?.email ? t("Change", "বদলান") : t("Add", "যোগ করুন")}</Button>}>
            {mail === null ? "…" : mail.email ?? t("Not added. Add one to reset your password yourself.", "দেওয়া হয়নি। দিলে নিজেই পাসওয়ার্ড বদলাতে পারবেন।")}
            {mail?.pending && <span className="block text-body-3 text-text-secondary">{t(`Waiting for you to open the link sent to ${mail.pending}`, `${mail.pending} ঠিকানায় পাঠানো লিংক খোলার অপেক্ষায়`)}</span>}
          </Fact>
          <Fact label={t("Password", "পাসওয়ার্ড")} action={<Button size="sm" variant="secondary" onClick={() => setOpen("password")}>{t("Change", "বদলান")}</Button>}>••••••••</Fact>
        </dl>
      </Section>

      <Section title={t("Language and app", "ভাষা ও অ্যাপ")}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-label-1 font-medium text-text-primary">{t("Screens on this device", "এই ডিভাইসের স্ক্রিন")}</p>
              <p className="text-body-2 text-text-secondary">{t("Prescription dosing always prints in Bangla.", "প্রেসক্রিপশনে ওষুধের নিয়ম সবসময় বাংলায় ছাপা হয়।")}</p>
            </div>
            <SegmentedControl label={t("Screens on this device", "এই ডিভাইসের স্ক্রিন")} value={lang} onChange={(v) => setLang(v === "bn" ? "bn" : "en")} segments={segments} />
          </div>
          {data.smsLanguage !== null && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-label-1 font-medium text-text-primary">{t("Text messages to you", "আপনাকে পাঠানো মেসেজ")}</p>
                <p className="text-body-2 text-text-secondary">{t("They keep this language on any device you use.", "যে ডিভাইসই ব্যবহার করুন, মেসেজ এই ভাষাতেই যাবে।")}</p>
              </div>
              <SegmentedControl label={t("Text messages to you", "আপনাকে পাঠানো মেসেজ")} value={sms} onChange={saveSms} segments={segments} />
            </div>
          )}
          <InstallAppCard />
        </div>
      </Section>

      <Button className="w-fit" variant="ghost" loading={leaving} onClick={signOut} leftIcon={<LogOut size={18} aria-hidden />}>{t("Sign out", "সাইন আউট")}</Button>

      {open === "details" && <EditDetails data={data} onClose={close} onSaved={() => saved(t("Details saved", "তথ্য রাখা হয়েছে"))} />}
      {open === "health" && h && <EditHealth data={data} onClose={close} onSaved={() => saved(t("Health details saved", "স্বাস্থ্যের তথ্য রাখা হয়েছে"))} />}
      {open === "password" && <EditPassword onClose={close} onSaved={() => saved(t("Password changed", "পাসওয়ার্ড বদলানো হয়েছে"))} />}
      {open === "email" && <EditEmail onClose={close} onSent={(pending) => { setMail((m) => ({ email: m?.email ?? null, pending })); show({ status: "success", title: t("Open the link we emailed you", "ইমেইলে পাঠানো লিংকটি খুলুন"), description: pending }); close(); }} />}
    </div>
  );
}

/** One small form in a dialog: runs `save`, shows what went wrong. */
function useSave(save: () => Promise<void>) {
  const { lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run() {
    setBusy(true);
    setErr("");
    try {
      await save();
    } catch (e) {
      setErr(say(lang, (e as Error).message));
      setBusy(false);
    }
  }
  return { busy, run, error: err ? <Alert status="error" title={err} live="assertive" /> : null };
}

function EditDetails({ data, onClose, onSaved }: { data: Data; onClose: () => void; onSaved: () => void }) {
  const { t } = useLang();
  const me = data.people.find((p) => p.self)!;
  const [f, setF] = useState({ name: me.name, age: me.age?.toString() ?? "", gender: me.gender ?? "" });
  const s = useSave(async () => { await send("/api/patient/profile", "PATCH", f); onSaved(); });
  return (
    <Modal open onClose={onClose} size="md" title={t("Edit your details", "আপনার তথ্য বদলান")} description={t("Bookings you already made keep the name they were made with.", "আগের বুকিংয়ে যে নাম ছিল সেটিই থাকবে।")} footer={<Button fullWidth loading={s.busy} onClick={s.run}>{t("Save details", "তথ্য রাখুন")}</Button>}>
      <div className="flex flex-col gap-4">
        <TextInput label={t("Full name", "পুরো নাম")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label={t("Age", "বয়স")} inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
          <Select label={t("Sex", "লিঙ্গ")} value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as typeof f.gender })} placeholder={t("Choose", "বেছে নিন")} options={[{ value: "female", label: t("Female", "নারী") }, { value: "male", label: t("Male", "পুরুষ") }, { value: "other", label: t("Other", "অন্যান্য") }]} />
        </div>
        {s.error}
      </div>
    </Modal>
  );
}

function EditHealth({ data, onClose, onSaved }: { data: Data; onClose: () => void; onSaved: () => void }) {
  const { t } = useLang();
  const h = data.health!;
  const [f, setF] = useState({ allergies: h.allergies ?? "", conditions: h.conditions ?? "", no_conditions: h.no_conditions });
  const s = useSave(async () => { await send("/api/patient/profile", "PATCH", { health: f }); onSaved(); });
  const recorded = h.recorded.map((r) => r.allergies).join(", ");
  return (
    <Modal open onClose={onClose} size="md" title={t("Edit health details", "স্বাস্থ্যের তথ্য বদলান")} description={t("Doctors you book can see these.", "আপনি যে চিকিৎসকের কাছে বুক করেন তিনি এগুলো দেখতে পান।")} footer={<Button fullWidth loading={s.busy} onClick={s.run}>{t("Save health details", "স্বাস্থ্যের তথ্য রাখুন")}</Button>}>
      <div className="flex flex-col gap-4">
        <TextArea label={recorded ? t("Other allergies", "অন্য অ্যালার্জি") : t("Allergies", "অ্যালার্জি")} rows={2} maxLength={500} value={f.allergies} onChange={(e) => setF({ ...f, allergies: e.target.value })} hint={recorded ? t(`Your doctor recorded ${recorded}. Only a doctor can remove it.`, `চিকিৎসক লিখেছেন: ${recorded}। শুধু চিকিৎসক এটি সরাতে পারেন।`) : t("Medicines or food, like penicillin or prawns.", "ওষুধ বা খাবার, যেমন পেনিসিলিন বা চিংড়ি।")} />
        <TextArea label={t("Long-term conditions", "দীর্ঘদিনের রোগ")} rows={2} maxLength={500} disabled={f.no_conditions} value={f.no_conditions ? "" : f.conditions} onChange={(e) => setF({ ...f, conditions: e.target.value })} hint={t("Like diabetes, asthma or high blood pressure.", "যেমন ডায়াবেটিস, হাঁপানি বা উচ্চ রক্তচাপ।")} />
        <Checkbox label={t("No conditions that I know of", "জানামতে কোনো রোগ নেই")} checked={f.no_conditions} onChange={(e) => setF({ ...f, no_conditions: e.target.checked })} />
        {s.error}
      </div>
    </Modal>
  );
}

function EditPassword({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useLang();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const s = useSave(async () => { await send("/api/auth/password", "POST", { current, password: next }); onSaved(); });
  return (
    <Modal open onClose={onClose} size="md" title={t("Change your password", "পাসওয়ার্ড বদলান")} footer={<Button fullWidth loading={s.busy} disabled={!current || !next} onClick={s.run}>{t("Save new password", "নতুন পাসওয়ার্ড রাখুন")}</Button>}>
      <div className="flex flex-col gap-4">
        <PasswordInput label={t("Current password", "এখনকার পাসওয়ার্ড")} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        <PasswordInput label={t("New password", "নতুন পাসওয়ার্ড")} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" hint={t("8 characters or more.", "৮ বা তার বেশি অক্ষর।")} />
        {s.error}
      </div>
    </Modal>
  );
}

function EditEmail({ onClose, onSent }: { onClose: () => void; onSent: (pending: string) => void }) {
  const { t } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const s = useSave(async () => { const j = await send("/api/auth/email", "POST", { email, password }); onSent(j.pending ?? email); });
  return (
    <Modal open onClose={onClose} size="md" title={t("Your email", "আপনার ইমেইল")} description={t("We send a link to check it. If you forget your password, you can make a new one from this email.", "ঠিকানা যাচাই করতে একটি লিংক পাঠাব। পাসওয়ার্ড ভুলে গেলে এই ইমেইল দিয়ে নতুনটি নিতে পারবেন।")} footer={<Button fullWidth loading={s.busy} disabled={!email.trim() || !password} onClick={s.run}>{t("Send link", "লিংক পাঠান")}</Button>}>
      <div className="flex flex-col gap-4">
        <TextInput label={t("New email", "নতুন ইমেইল")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <PasswordInput label={t("Your password", "আপনার পাসওয়ার্ড")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        {s.error}
      </div>
    </Modal>
  );
}
