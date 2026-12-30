"use client";
// What the doctor can do with the whole day: run the desk alone, close a
// session, or stop it (can't come today, or leaving early).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { Button, Modal } from "@/components/ds";
import { CloseSession } from "@/components/desk/CloseSession";
import { sessionName, type DeskData } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { time } from "@/lib/i18n";
import { useDoctor } from "../DoctorContext";

export function TodayMenu({ onChanged }: { onChanged: () => void }) {
  const { t, lang } = useLang();
  const { doctor } = useDoctor();
  const [menu, setMenu] = useState(false);
  const [want, setWant] = useState<"close" | "leave" | null>(null);
  const [data, setData] = useState<DeskData | null>(null);
  const [failed, setFailed] = useState(false);
  const [session, setSession] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [menu]);
  useEffect(() => {
    if (!want) return;
    let live = true;
    fetch("/api/desk", { cache: "no-store" }).then(async (r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j) => { if (live) { setData(j); setFailed(false); } }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [want]);

  const start = (w: "close" | "leave") => { setMenu(false); setData(null); setSession(null); setWant(w); };
  const stop = () => { setWant(null); setSession(null); };
  const open = (data?.sessions ?? []).filter((s) => !data?.closed.some((c) => c.session === s.n) && !s.off);
  const item = "block w-full rounded-8 px-3 py-2.5 text-left text-label-3 text-text-primary hover:bg-background-hover";

  return (
    <div className="relative" ref={ref}>
      <Button size="xs" variant="ghost" iconOnly label={t("More for today", "আজকের আরও কাজ")} leftIcon={<MoreHorizontal size={18} />} aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
      {menu && (
        <div className="absolute right-0 top-9 z-[var(--z-index-dropdown)] w-64 rounded-12 border border-border-tertiary bg-background-primary p-1 shadow-layered-md">
          <Link href="/desk" className={item}>{t("Run the desk myself", "ডেস্ক নিজেই চালাব")}</Link>
          {doctor.full && <button type="button" className={item} onClick={() => start("close")}>{t("Check and close the session", "সেশন দেখে বন্ধ করুন")}</button>}
          {doctor.full && <button type="button" className={item} onClick={() => start("leave")}>{t("Can't come today, or leaving early", "আজ আসতে পারছি না, বা আগে চলে যাচ্ছি")}</button>}
        </div>
      )}
      {want && session === null && (
        <Modal open onClose={stop} title={want === "leave" ? t("Which session are you stopping?", "কোন সেশন থামাচ্ছেন?") : t("Which session?", "কোন সেশন?")}>
          <div className="flex flex-col gap-2">
            {failed ? <p className="text-body-2 text-status-error-base">{t("Couldn't load today. Close and try again.", "আজকের তথ্য আনা যায়নি। বন্ধ করে আবার চেষ্টা করুন।")}</p>
              : !data ? <p className="text-body-2 text-text-secondary">{t("Loading…", "আনা হচ্ছে…")}</p>
              : open.length === 0 ? <p className="text-body-2 text-text-secondary">{t("There's no open session today.", "আজ কোনো খোলা সেশন নেই।")}</p>
              : open.map((s) => (
                <Button key={s.n} variant="secondary" fullWidth onClick={() => setSession(s.n)}>
                  {data.sessions.length > 1 ? `${sessionName(lang, s.n)}, ` : ""}{time(lang, s.start)} – {time(lang, s.end)}
                </Button>
              ))}
          </div>
        </Modal>
      )}
      {want && session !== null && <CloseSession session={session} leave={want === "leave"} onClose={stop} onDone={() => { stop(); onChanged(); }} />}
    </div>
  );
}
