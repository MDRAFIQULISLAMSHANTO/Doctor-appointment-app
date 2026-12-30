"use client";
// "Use a saved set": the doctor's usual prescription for a condition, added
// to the one being written, or saved from it.
import { useEffect, useState } from "react";
import { BookmarkPlus, FolderOpen, Trash2 } from "lucide-react";
import { Alert, Button, Modal, TextInput, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { digits } from "@/lib/i18n";
import type { Medicine, RxSet } from "@/lib/doctor/types";

type Current = { medicines: Medicine[]; investigations: string; advice: string; diagnosis: string };

export function SavedSets({ current, allergies, onUse }: { current: Current; allergies?: string | null; onUse: (s: RxSet) => void }) {
  const { t, lang } = useLang();
  const { show } = useToast();
  const [open, setOpen] = useState<"use" | "save" | null>(null);
  const [sets, setSets] = useState<RxSet[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState("");

  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch("/api/doctor/rx-sets", { cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j) => { if (live) { setSets(j.sets ?? []); setFailed(false); } })
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [open]);

  const same = sets?.find((s) => s.name.trim().toLowerCase() === name.trim().toLowerCase());
  const canSave = current.medicines.length > 0 || !!current.investigations.trim() || !!current.advice.trim();

  async function save() {
    setBusy("save");
    const r = await fetch("/api/doctor/rx-sets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: same?.id, name, medicines: current.medicines, investigations: current.investigations, advice: current.advice }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy("");
    if (!r?.ok) return show({ status: "error", title: t("Set not saved", "সেট রাখা যায়নি"), description: j?.error });
    show({ status: "success", title: t(`Saved as ${name.trim()}`, `${name.trim()} নামে রাখা হয়েছে`) });
    setOpen(null);
  }

  async function remove(id: string) {
    setBusy(id);
    const r = await fetch(`/api/doctor/rx-sets?id=${id}`, { method: "DELETE" }).catch(() => null);
    setBusy("");
    setAsking("");
    if (!r?.ok) return show({ status: "error", title: t("Couldn't delete it. Try again.", "মোছা যায়নি। আবার চেষ্টা করুন।") });
    setSets((l) => l?.filter((s) => s.id !== id) ?? null);
  }

  return (
    <>
      <span className="flex flex-wrap gap-1.5">
        <Button size="xs" variant="secondary" leftIcon={<FolderOpen size={14} aria-hidden />} onClick={() => setOpen("use")}>{t("Use a saved set", "রাখা সেট ব্যবহার করুন")}</Button>
        {canSave && <Button size="xs" variant="ghost" leftIcon={<BookmarkPlus size={14} aria-hidden />} onClick={() => { setName(current.diagnosis.split("\n")[0].slice(0, 80)); setOpen("save"); }}>{t("Save as a set", "সেট হিসেবে রাখুন")}</Button>}
      </span>

      {open === "use" && (
        <Modal open onClose={() => setOpen(null)} size="md" title={t("Your saved sets", "আপনার রাখা সেট")} description={t("Adds the medicines, tests and advice. You can change anything after.", "ওষুধ, পরীক্ষা ও পরামর্শ যোগ হবে। পরে বদলানো যাবে।")}>
          <div className="flex flex-col gap-3">
            {allergies && <Alert status="warning" title={t(`Allergy: ${allergies}`, `অ্যালার্জি: ${allergies}`)} description={t("Check each medicine before you print.", "প্রিন্টের আগে প্রতিটি ওষুধ দেখে নিন।")} />}
            {failed ? <p className="text-body-2 text-status-error-base">{t("Couldn't load your sets. Close and try again.", "সেট আনা যায়নি। বন্ধ করে আবার চেষ্টা করুন।")}</p>
              : sets === null ? <p className="text-body-2 text-text-secondary">{t("Loading…", "আনা হচ্ছে…")}</p>
              : sets.length === 0 ? <p className="text-body-2 text-text-secondary">{t("No sets yet. Write a prescription you use often, then choose Save as a set.", "এখনও কোনো সেট নেই। প্রায়ই দেন এমন প্রেসক্রিপশন লিখে সেট হিসেবে রাখুন।")}</p>
              : (
                <ul className="divide-y divide-border-tertiary rounded-12 border border-border-tertiary">
                  {sets.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-label-2 font-medium text-text-primary">{s.name}</p>
                        <p className="truncate text-body-3 text-text-secondary">{s.medicines.length ? s.medicines.map((m) => m.name).join(", ") : t("Tests and advice only", "শুধু পরীক্ষা ও পরামর্শ")}</p>
                      </div>
                      {asking === s.id ? (
                        <Button size="xs" variant="destructive" loading={busy === s.id} onClick={() => remove(s.id)}>{t("Delete it", "মুছুন")}</Button>
                      ) : (
                        <>
                          <Button size="xs" variant="ghost" iconOnly label={t(`Delete ${s.name}`, `${s.name} মুছুন`)} leftIcon={<Trash2 size={16} />} onClick={() => setAsking(s.id)} />
                          <Button size="xs" onClick={() => { onUse(s); setOpen(null); }}>{t("Use", "ব্যবহার")}</Button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </Modal>
      )}
      {open === "save" && (
        <Modal open onClose={() => setOpen(null)} title={t("Save as a set", "সেট হিসেবে রাখুন")} description={t(`${current.medicines.length} medicines, with the tests and advice. No patient details are kept.`, `${digits(lang, current.medicines.length)}টি ওষুধ, সাথে পরীক্ষা ও পরামর্শ। রোগীর কোনো তথ্য থাকে না।`)}
          footer={<><Button variant="secondary" onClick={() => setOpen(null)}>{t("Back", "ফিরে যান")}</Button><Button disabled={!name.trim()} loading={busy === "save"} onClick={save}>{same ? t("Replace the old one", "আগেরটির বদলে রাখুন") : t("Save set", "সেট রাখুন")}</Button></>}>
          <TextInput label={t("Name", "নাম")} placeholder={t("e.g. Low back pain", "যেমন কোমর ব্যথা")} value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} hint={same ? t("You already have a set with this name.", "এই নামে আগে থেকেই একটি সেট আছে।") : undefined} autoFocus />
        </Modal>
      )}
    </>
  );
}
