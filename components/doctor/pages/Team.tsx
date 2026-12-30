"use client";
// Assistant: invite someone to run the front desk (check-in, payments,
// walk-ins), send them a fresh link, or stop their access.
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, MessageCircle, UserPlus } from "lucide-react";
import { Badge, Banner, Button, Card, Modal, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { digits, dayMonth, pick, type Lang } from "@/lib/i18n";
import { useDoctor } from "../DoctorContext";

type Staff = { id: string; name: string; phone: string; status: "invited" | "active"; token_expires: string | null; created_at: string; joined_at: string | null; last_seen_at: string | null };

const ago = (lang: Lang, iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 10) return pick(lang, "active now", "এখন চালু");
  if (m < 60) return pick(lang, `seen ${m} min ago`, `${digits(lang, m)} মিনিট আগে দেখা গেছে`);
  const h = Math.round(m / 60);
  if (h < 24) return pick(lang, `seen ${h} h ago`, `${digits(lang, h)} ঘণ্টা আগে দেখা গেছে`);
  return pick(lang, `seen ${dayMonth(lang, iso)}`, `${dayMonth(lang, iso)} দেখা গেছে`);
};

export function Team() {
  const { t, lang } = useLang();
  const { doctor } = useDoctor();
  const { show } = useToast();
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [full, setFull] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [link, setLink] = useState<{ name: string; phone: string; url: string } | null>(null);
  const [removing, setRemoving] = useState<Staff | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/doctor/team").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) { setFull(j.full); setStaff(j.staff); } }).catch(() => setStaff([]));
  }, []);
  useEffect(load, [load]);

  async function invite() {
    setSaving(true);
    const r = await fetch("/api/doctor/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, phone }) });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { show({ status: "error", title: j.error || t("Couldn't save. Try again.", "রাখা যায়নি। আবার চেষ্টা করুন।") }); return; }
    setLink({ name: j.staff.name, phone: j.staff.phone, url: j.link });
    setName(""); setPhone("");
    load();
  }

  async function relink(s: Staff) {
    setBusy(s.id);
    const r = await fetch("/api/doctor/team", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id }) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) { show({ status: "error", title: j.error || t("Couldn't make a new link.", "নতুন লিংক বানানো যায়নি।") }); return; }
    setLink({ name: s.name, phone: s.phone, url: j.link });
    load();
  }

  async function remove(s: Staff) {
    setBusy(s.id);
    const r = await fetch(`/api/doctor/team?id=${s.id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    setRemoving(null);
    if (!r.ok) { show({ status: "error", title: j.error || t("Couldn't remove. Try again.", "বাদ দেওয়া যায়নি। আবার চেষ্টা করুন।") }); return; }
    show({ status: "success", title: t(`${s.name} can't open your desk any more`, `${s.name} আর আপনার ডেস্ক খুলতে পারবেন না`) });
    load();
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">{t("Assistant", "সহকারী")}</h1>
        <p className="mt-1 text-body-2 text-text-secondary">
          {t("Someone at your chamber can check patients in, take fees and add walk-ins on their own phone. They never see prescriptions, notes or history.", "চেম্বারের কেউ নিজের ফোনে রোগীর উপস্থিতি, ফি ও সরাসরি আসা রোগী যোগ করতে পারবেন। প্রেসক্রিপশন, নোট বা আগের রেকর্ড তাঁরা কখনও দেখেন না।")}
        </p>
      </div>

      {!full && <Banner status="information" title={t("Assistants open after the database update", "ডাটাবেস আপডেটের পর সহকারী যোগ করা যাবে")} description={t("Everything else keeps working meanwhile.", "ততদিন বাকি সব চলবে।")} />}

      <Card title={t("People who run your desk", "যাঁরা আপনার ডেস্ক চালান")}>
        <div className="mt-4">
          {staff === null ? (
            <div className="h-20 animate-pulse rounded-12 bg-background-tertiary" />
          ) : staff.length === 0 ? (
            <p className="text-body-2 text-text-secondary">{t("No one yet. Invite your assistant below; they get a link to open on their phone.", "এখনও কেউ নেই। নিচে সহকারীকে ডাকুন; তিনি ফোনে খোলার একটি লিংক পাবেন।")}</p>
          ) : (
            <ul className="divide-y divide-border-tertiary">
              {staff.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-label-2 font-semibold text-text-primary">
                      {s.name}
                      {s.status === "active" ? <Badge color="green" size="sm">{t("Joined", "যুক্ত হয়েছেন")}</Badge> : <Badge color="orange" size="sm">{t("Link sent", "লিংক পাঠানো হয়েছে")}</Badge>}
                    </p>
                    <p className="text-body-3 text-text-secondary">
                      {s.phone}
                      {s.status === "active" && s.last_seen_at ? ` · ${ago(lang, s.last_seen_at)}` : ""}
                      {s.status === "invited" && s.token_expires ? t(` · link works until ${dayMonth(lang, s.token_expires)}`, ` · লিংক চলবে ${dayMonth(lang, s.token_expires)} পর্যন্ত`) : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" loading={busy === s.id} onClick={() => relink(s)}>{t("New link", "নতুন লিংক")}</Button>
                    <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => setRemoving(s)}>{t("Remove", "বাদ দিন")}</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card title={t("Invite an assistant", "সহকারীকে ডাকুন")} description={t("Use the number they'll sign in with.", "যে নম্বর দিয়ে তিনি সাইন ইন করবেন, সেটি দিন।")}>
        <form className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); invite(); }}>
          <TextInput label={t("Name", "নাম")} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Rahim", "রহিম")} maxLength={60} />
          <TextInput label={t("Mobile number", "মোবাইল নম্বর")} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          <Button htmlType="submit" leftIcon={<UserPlus size={18} aria-hidden />} loading={saving} disabled={!full || !name.trim() || !phone.trim()}>{t("Invite", "ডাকুন")}</Button>
        </form>
      </Card>

      {link && <LinkModal {...link} doctor={doctor.name} onClose={() => setLink(null)} />}

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        type="destructive"
        title={t(`Remove ${removing?.name ?? ""}?`, `${removing?.name ?? ""}-কে বাদ দেবেন?`)}
        description={t("They're signed out of your desk straight away. You can invite them again later.", "তিনি সঙ্গে সঙ্গে আপনার ডেস্ক থেকে বের হয়ে যাবেন। পরে আবার ডাকতে পারবেন।")}
        footer={<>
          <Button variant="secondary" onClick={() => setRemoving(null)}>{t("Back", "ফিরে যান")}</Button>
          <Button variant="destructive" loading={busy === removing?.id} onClick={() => removing && remove(removing)}>{t("Remove", "বাদ দিন")}</Button>
        </>}
      />
    </div>
  );
}

function LinkModal({ name, phone, url, doctor, onClose }: { name: string; phone: string; url: string; doctor: string; onClose: () => void }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const text = t(`${name}, this is your link to run ${doctor}'s desk on BookMyDoc. Open it on your phone: ${url}`, `${name}, BookMyDoc-এ ${doctor}-এর ডেস্ক চালানোর লিংক এটি। আপনার ফোনে খুলুন: ${url}`);
  const wa = `https://wa.me/88${phone.replace(/^88/, "")}?text=${encodeURIComponent(text)}`;
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link stays on screen to copy by hand */ }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={t(`Send ${name} this link`, `${name}-কে এই লিংক পাঠান`)}
      description={t("It works once, for 7 days. We only show it now, so send it before you close this.", "লিংকটি একবার চলে, ৭ দিনের মধ্যে। শুধু এখনই দেখানো হচ্ছে, তাই বন্ধ করার আগে পাঠিয়ে দিন।")}
      footer={<Button onClick={onClose}>{t("Done", "হয়েছে")}</Button>}
    >
      <div className="flex flex-col gap-3 pb-2">
        <p className="break-all rounded-12 bg-background-secondary px-4 py-3 font-mono text-body-3 text-text-primary">{url}</p>
        <div className="flex flex-wrap gap-2">
          <a href={wa} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary"><MessageCircle size={16} aria-hidden /> {t("Send on WhatsApp", "WhatsApp-এ পাঠান")}</a>
          <Button size="sm" variant="secondary" leftIcon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} onClick={copy}>{copied ? t("Copied", "কপি হয়েছে") : t("Copy link", "লিংক কপি")}</Button>
        </div>
      </div>
    </Modal>
  );
}
