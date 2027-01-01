"use client";
// The doctor's side of a video visit, beside the prescription (Doctor
// 7.26–7.31): start it, talk while writing, or phone instead.
import { useEffect, useRef, useState } from "react";
import { Copy, Phone, Send, Video } from "lucide-react";
import { Alert, Button, ButtonLink, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import type { Visit } from "@/lib/doctor/types";
import { phoneText, time } from "@/lib/i18n";
import { VideoCall, type Line } from "@/lib/video/call";
import type { DoctorPoll } from "@/lib/video/types";
import { MediaButtons, Screen, useMedia } from "./media";

const first = (name: string) => name.trim().split(/\s+/)[0];

async function ask(id: string, body: Record<string, unknown>) {
  const r = await fetch(`/api/doctor/visits/${id}/video`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return { ok: !!r?.ok, json: (await r?.json().catch(() => ({}))) as { link?: string; error?: string } };
}

function LinkButtons({ id, size = "sm" }: { id: string; size?: "sm" | "xs" }) {
  const { t } = useLang();
  const { show } = useToast();
  const [busy, setBusy] = useState("");
  async function go(send: boolean) {
    setBusy(send ? "send" : "copy");
    const r = await ask(id, { action: "link", send });
    setBusy("");
    if (!r.ok || !r.json.link) return show({ status: "error", title: say(t, r.json.error) });
    if (send) return show({ status: "success", title: t("Link sent by SMS", "এসএমএসে লিংক পাঠানো হয়েছে") });
    try {
      await navigator.clipboard.writeText(r.json.link);
      show({ status: "success", title: t("Link copied", "লিংক কপি হয়েছে") });
    } catch {
      show({ status: "info", title: r.json.link });
    }
  }
  return (
    <>
      <Button size={size} variant="secondary" loading={busy === "send"} leftIcon={<Send size={16} aria-hidden />} onClick={() => go(true)}>{t("Send the link again", "লিংক আবার পাঠান")}</Button>
      <Button size={size} variant="ghost" loading={busy === "copy"} leftIcon={<Copy size={16} aria-hidden />} onClick={() => go(false)}>{t("Copy the link", "লিংক কপি করুন")}</Button>
    </>
  );
}

function say(t: (en: string, bn: string) => string, e?: string) {
  if (e?.startsWith("Text messages aren't")) return t(e, "মেসেজ চালু নেই। লিংক কপি করে নিজে পাঠান।");
  if (e?.startsWith("The link was just sent")) return t(e, "লিংক এইমাত্র পাঠানো হয়েছে। এক মিনিট অপেক্ষা করুন।");
  if (e?.startsWith("Video opens after")) return t(e, "ডাটাবেস আপডেটের পর ভিডিও চালু হবে।");
  return t("Couldn't do that. Try again.", "করা যায়নি। আবার চেষ্টা করুন।");
}

/** Before the visit: what was booked, and Start video. */
export function VideoStart({ visit, onStart }: { visit: Visit; onStart: () => void }) {
  const { t, lang } = useLang();
  const name = visit.patient?.name ?? t("the patient", "রোগী");
  return (
    <section className="flex flex-col gap-3 border-b border-border-tertiary bg-brand-subtle px-4 py-4 md:px-5">
      <div>
        <h3 className="text-label-1 font-semibold text-text-primary">{t("Online visit, by video", "অনলাইন ভিজিট, ভিডিওতে")}</h3>
        <p className="text-body-2 text-text-secondary">{t(`They booked ${visit.time_slot}, and have the video link on their booking page. You can read their file first.`, `${time(lang, visit.time_slot)}-এ বুক করেছেন, ভিডিওর লিংক তাঁদের বুকিং পেজে আছে। আগে ফাইলটি দেখে নিতে পারেন।`)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" leftIcon={<Video size={16} aria-hidden />} onClick={onStart}>{t(`Start video with ${first(name)}`, `${first(name)}-এর সাথে ভিডিও শুরু করুন`)}</Button>
        <LinkButtons id={visit.id} />
      </div>
    </section>
  );
}

/** During the visit. */
export function DoctorVideo({ visit, doctor, onLater, onNoShow }: { visit: Visit; doctor: string; onLater: () => void; onNoShow: () => void }) {
  const { t } = useLang();
  const { show } = useToast();
  const [info, setInfo] = useState<DoctorPoll | null>(null);
  const [line, setLine] = useState<Line>("off");
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [offline, setOffline] = useState(false);
  const [problem, setProblem] = useState("");
  const [take, setTake] = useState(0);
  const [switching, setSwitching] = useState(false);
  const phone = info?.mode === "phone";
  const busy = !!info?.busy;
  const media = useMedia(!phone && !busy);
  const call = useRef<VideoCall | null>(null);
  const name = visit.patient?.name ?? t("Patient", "রোগী");
  const ready = media.state !== "asking" || phone;

  // The call starts once the camera has answered, yes or no: without it the
  // doctor can still see and hear the patient.
  useEffect(() => {
    if (!ready) return;
    const c = new VideoCall("doctor", `/api/doctor/visits/${visit.id}/video`, {
      info: (p) => { if (p.error) setProblem(p.error); else { setProblem(""); setInfo(p as DoctorPoll); } },
      line: setLine,
      remote: setRemote,
      offline: setOffline,
    });
    call.current = c;
    c.start(null, take ? "take" : "poll");
    const bye = () => c.stop();
    window.addEventListener("pagehide", bye);
    return () => { window.removeEventListener("pagehide", bye); c.stop(); call.current = null; };
  }, [ready, visit.id, take]);

  useEffect(() => { void call.current?.setStream(media.stream); }, [media.stream, ready, take]);

  async function mode(action: "phone" | "video") {
    setSwitching(true);
    const r = await ask(visit.id, { action });
    setSwitching(false);
    if (!r.ok) return show({ status: "error", title: say(t, r.json.error) });
    setInfo((i) => ({ patient: null, answer: null, ...i, mode: action }));
  }

  if (problem) return <div className="p-4"><Alert status="warning" title={say(t, problem)} /></div>;
  if (busy) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <Alert status="information" title={t("This video is open on another screen", "ভিডিওটি অন্য স্ক্রিনে খোলা আছে")} action={<Button size="xs" variant="secondary" onClick={() => { setInfo(null); setTake((n) => n + 1); }}>{t("Move it here", "এখানে আনুন")}</Button>} />
      </div>
    );
  }
  if (phone) {
    return (
      <section className="flex flex-col gap-3 p-4">
        <div>
          <h3 className="text-label-1 font-semibold text-text-primary">{t("This visit is by phone", "এই ভিজিট ফোনে হচ্ছে")}</h3>
          {visit.patient?.phone && <p className="text-body-2 text-text-secondary">{t(`Phone them on ${phoneText(visit.patient.phone)}.`, `${phoneText(visit.patient.phone)} নম্বরে ফোন করুন।`)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {visit.patient?.phone && <ButtonLink size="sm" href={`tel:${visit.patient.phone}`} leftIcon={<Phone size={16} aria-hidden />}>{t("Call phone", "ফোন করুন")}</ButtonLink>}
          <Button size="sm" variant="secondary" loading={switching} leftIcon={<Video size={16} aria-hidden />} onClick={() => mode("video")}>{t("Back to video", "ভিডিওতে ফিরুন")}</Button>
        </div>
      </section>
    );
  }

  const here = !!info?.patient;
  return (
    <section className="flex flex-col gap-3 p-4" aria-label={t("Video visit", "ভিডিও ভিজিট")}>
      <Screen stream={remote} name={name} label={line === "on" ? name : here ? t("Connecting…", "সংযোগ হচ্ছে…") : name} className="aspect-[4/3] w-full">
        <Screen own small stream={media.stream} showVideo={!media.cameraOff} name={doctor} label={t("You", "আপনি")} className="!absolute bottom-3 right-3 h-20 w-16 border border-white/70" />
      </Screen>
      <div aria-live="polite">
        {(offline || line === "lost") && <Alert status="warning" title={t("Connection lost, trying again", "সংযোগ কেটে গেছে, আবার চেষ্টা হচ্ছে")} description={t("If it doesn't come back, phone them instead.", "না ফিরলে ফোন করুন।")} />}
        {media.state === "blocked" && <Alert status="error" title={t("We can't use your camera or microphone", "ক্যামেরা বা মাইক্রোফোন ব্যবহার করা যাচ্ছে না")} description={t("Allow them for this page in your browser, then try again.", "ব্রাউজারে এই পেজের জন্য অনুমতি দিন, তারপর আবার চেষ্টা করুন।")} action={<Button size="xs" variant="secondary" onClick={media.ask}>{t("Try again", "আবার চেষ্টা করুন")}</Button>} />}
        {info && !here && line !== "on" && !offline && (
          <div>
            <p className="text-label-1 font-semibold text-text-primary">{t(`${first(name)} hasn't joined yet`, `${first(name)} এখনও যোগ দেননি`)}</p>
            <p className="text-body-2 text-text-secondary">{t("The video starts by itself when they open the link.", "তাঁরা লিংক খুললেই ভিডিও নিজে থেকে শুরু হবে।")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <LinkButtons id={visit.id} size="xs" />
              <Button size="xs" variant="secondary" onClick={onLater}>{t("Not there, try later", "নেই, পরে চেষ্টা করব")}</Button>
              <Button size="xs" variant="secondary" onClick={onNoShow}>{t("Didn't join", "যোগ দেননি")}</Button>
            </div>
          </div>
        )}
      </div>
      <MediaButtons media={media} size="xs"><Button size="xs" variant="ghost" loading={switching} leftIcon={<Phone size={16} aria-hidden />} onClick={() => mode("phone")}>{t("Phone instead", "বদলে ফোন করুন")}</Button></MediaButtons>
      <p className="text-body-3 text-text-tertiary">{t("The video ends when you finish the visit. It isn't recorded.", "ভিজিট শেষ করলে ভিডিও বন্ধ হবে। রেকর্ড করা হয় না।")}</p>
    </section>
  );
}
