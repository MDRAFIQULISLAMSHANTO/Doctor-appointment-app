"use client";
// The patient's side of a video visit, in any browser (Patient journey
// 7.20–7.34): check yourself, join, wait, talk, and what comes after.
import { useEffect, useRef, useState } from "react";
import { LogOut, Phone } from "lucide-react";
import { Alert, Button, ButtonLink } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { digits, longDate, phoneText, time } from "@/lib/i18n";
import { VideoCall, type Line } from "@/lib/video/call";
import type { PatientPoll, PatientState } from "@/lib/video/types";
import { MediaButtons, Screen, useMedia } from "./media";

export type VideoVisit = {
  room: string; state: PatientState; date: string; time: string; today: boolean; patient: string; phone: string;
  doctor: { name: string; slug: string; phone: string | null }; ticket: string | null; guest: boolean; rx: boolean;
};

const tel = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;

export function PatientVideo({ visit: v }: { visit: VideoVisit }) {
  const { t, lang } = useLang();
  const [joined, setJoined] = useState(false);
  const [info, setInfo] = useState<PatientPoll | null>(null);
  const [line, setLine] = useState<Line>("off");
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [offline, setOffline] = useState(false);
  const state = info?.state ?? v.state;
  const over = state === "done" || state === "gone";
  const replaced = !!info?.replaced;
  const byPhone = info?.mode === "phone" && joined;
  const media = useMedia(!over && !replaced && !byPhone);
  const call = useRef<VideoCall | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    streamRef.current = media.stream;
    if (media.stream) void call.current?.setStream(media.stream);
  }, [media.stream]);

  useEffect(() => {
    if (!joined) return;
    const c = new VideoCall("patient", `/api/v/${v.room}`, {
      info: (p) => { if (p.state) setInfo(p as PatientPoll); },
      line: setLine,
      remote: setRemote,
      offline: setOffline,
    });
    call.current = c;
    c.start(streamRef.current, "join");
    const bye = () => c.stop();
    window.addEventListener("pagehide", bye);
    // Keep the screen on while waiting and talking, where the phone allows it.
    let lock: { release: () => Promise<void> } | null = null;
    const stay = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    stay();
    document.addEventListener("visibilitychange", stay);
    // A page brought back by the Back button starts again.
    const back = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
    window.addEventListener("pageshow", back);
    return () => {
      window.removeEventListener("pagehide", bye);
      window.removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", stay);
      lock?.release().catch(() => {});
      c.stop();
      call.current = null;
    };
  }, [joined, v.room]);

  const leave = () => { setJoined(false); setInfo(null); setLine("off"); setRemote(null); setOffline(false); };
  const chamber = v.doctor.phone && <ButtonLink variant="secondary" href={tel(v.doctor.phone)} leftIcon={<Phone size={18} aria-hidden />}>{t("Call the chamber", "চেম্বারে ফোন করুন")}</ButtonLink>;

  if (state === "gone") {
    return (
      <Frame title={t("This video link doesn't work anymore", "এই ভিডিও লিংকটি আর কাজ করে না")} sub={t("The booking was moved, cancelled or has passed. If you have a newer SMS, open the link in it.", "বুকিংটি সরানো বা বাতিল হয়েছে, বা সময় পেরিয়ে গেছে। নতুন এসএমএস পেয়ে থাকলে তার লিংকটি খুলুন।")}>
        <div className="flex flex-wrap gap-2">
          {v.ticket && <ButtonLink href={`/b/${v.ticket}`}>{t("Open my booking", "আমার বুকিং খুলুন")}</ButtonLink>}
          {chamber}
          <ButtonLink variant="secondary" href={`/${v.doctor.slug}`}>{t("Go to the doctor's page", "চিকিৎসকের পেজে যান")}</ButtonLink>
        </div>
      </Frame>
    );
  }
  if (state === "done") {
    const rx = info?.rx ?? v.rx;
    return (
      <Frame title={t("Your visit is finished", "আপনার ভিজিট শেষ হয়েছে")} sub={rx ? t("The prescription is ready. It's in the patient's account.", "প্রেসক্রিপশন তৈরি। রোগীর অ্যাকাউন্টে দেখা যাবে।") : undefined}>
        <div className="flex flex-wrap gap-2">
          {v.guest
            ? <ButtonLink href="/patient/register">{t("Create an account to see it", "দেখতে অ্যাকাউন্ট খুলুন")}</ButtonLink>
            : <ButtonLink href="/patient?tab=prescriptions">{t("See the prescription", "প্রেসক্রিপশন দেখুন")}</ButtonLink>}
          {chamber}
        </div>
      </Frame>
    );
  }
  if (replaced) {
    return (
      <Frame title={t("The visit is open somewhere else", "ভিজিটটি অন্য জায়গায় খোলা আছে")} sub={t("You opened this link on another phone or tab. Use that one, or move the visit here.", "লিংকটি অন্য ফোন বা ট্যাবে খোলা হয়েছে। সেটি ব্যবহার করুন, বা এখানে নিয়ে আসুন।")}>
        <Button onClick={() => location.reload()}>{t("Use this one", "এটি ব্যবহার করব")}</Button>
      </Frame>
    );
  }
  if (byPhone) {
    return (
      <Frame title={t(`${v.doctor.name} is phoning you`, `${v.doctor.name} আপনাকে ফোন করছেন`)} sub={t(`This visit is by phone, not video. Keep ${phoneText(v.phone)} free. If the doctor goes back to video, it starts here by itself.`, `এই ভিজিট ভিডিওতে নয়, ফোনে হবে। ${phoneText(v.phone)} নম্বরটি খালি রাখুন। চিকিৎসক ভিডিওতে ফিরলে এখানে নিজে থেকেই শুরু হবে।`)}>
        {chamber}
      </Frame>
    );
  }

  const blocked = media.state === "blocked" && (
    <Alert
      className="mt-4"
      status="error"
      live="assertive"
      title={t("We can't use your camera or microphone", "ক্যামেরা বা মাইক্রোফোন ব্যবহার করা যাচ্ছে না")}
      description={t("Allow them for this page in your browser, then try again.", "ব্রাউজারে এই পেজের জন্য অনুমতি দিন, তারপর আবার চেষ্টা করুন।")}
      action={<Button size="xs" variant="secondary" onClick={media.ask}>{t("Try again", "আবার চেষ্টা করুন")}</Button>}
    />
  );
  const me = t("You", "আপনি");

  if (joined) {
    const live = state === "live";
    const waiting = info?.waiting ?? 0;
    return (
      <main className="mx-auto w-full max-w-[540px] px-4 pb-16 pt-4 md:pt-8">
        {!live && (
          <div className="mb-4" aria-live="polite">
            <h1 className="text-h3 font-semibold text-text-primary">{t("You're in the waiting room", "আপনি অপেক্ষার ঘরে আছেন")}</h1>
            <p className="mt-1 text-body-1 text-text-secondary">
              {waiting > 0 ? t(`${waiting} ${waiting === 1 ? "person is" : "people are"} waiting before you. `, `আপনার আগে ${digits(lang, waiting)} জন অপেক্ষায় আছেন। `) : t("You're next. ", "এরপর আপনার পালা। ")}
              {t("Keep this page open. The video starts by itself.", "পেজটি খোলা রাখুন। ভিডিও নিজে থেকেই শুরু হবে।")}
            </p>
          </div>
        )}
        {(offline || line === "lost") && (
          <Alert className="mb-4" status="warning" live="assertive" title={t("Connection lost, trying again", "সংযোগ কেটে গেছে, আবার চেষ্টা হচ্ছে")} description={t(`Stay on this page. If it doesn't come back, the doctor phones you on ${phoneText(v.phone)}.`, `এই পেজেই থাকুন। সংযোগ না ফিরলে চিকিৎসক ${phoneText(v.phone)} নম্বরে ফোন করবেন।`)} />
        )}
        {live ? (
          <Screen stream={remote} name={v.doctor.name} label={line === "on" ? v.doctor.name : t("Connecting to the doctor…", "চিকিৎসকের সাথে সংযোগ হচ্ছে…")} className="aspect-[3/4] w-full sm:aspect-[7/5]">
            <Screen own small stream={media.stream} showVideo={!media.cameraOff} name={v.patient} label={me} className="!absolute bottom-3 right-3 h-28 w-20 border border-white/70" />
          </Screen>
        ) : (
          <Screen own stream={media.stream} showVideo={!media.cameraOff} name={v.patient} label={me} className="aspect-[4/3] w-full" />
        )}
        {blocked}
        <div className="mt-4">
          <MediaButtons media={media}><Button size="sm" variant="ghost" leftIcon={<LogOut size={16} aria-hidden />} onClick={leave}>{t("Leave", "বেরিয়ে যান")}</Button></MediaButtons>
        </div>
      </main>
    );
  }

  const early = state === "early";
  return (
    <main className="mx-auto w-full max-w-[430px] px-4 pb-16 pt-6 md:pt-8">
      <h1 className="text-h3 font-semibold text-text-primary">{t(`Video visit with ${v.doctor.name}`, `${v.doctor.name}-এর সাথে ভিডিও ভিজিট`)}</h1>
      <p className="mt-2 text-body-1 text-text-primary">{v.today ? t("Today, ", "আজ, ") : ""}{longDate(lang, v.date)}, {time(lang, v.time)}</p>
      <p className="mt-1 text-body-1 text-text-secondary">
        {early
          ? t("Check your camera and sound now. Come back to this page at your time to join.", "এখনই ক্যামেরা ও শব্দ দেখে নিন। সময়মতো এই পেজে ফিরে যোগ দিন।")
          : t("Check that you can see yourself, then join.", "নিজেকে দেখা যাচ্ছে কি না দেখুন, তারপর যোগ দিন।")}
      </p>
      <Screen own stream={media.stream} showVideo={!media.cameraOff} name={v.patient} label={me} className="mt-5 aspect-[4/3] w-full" />
      {blocked}
      <div className="mt-3 flex flex-wrap items-center gap-3"><MediaButtons media={media} /><SoundMeter stream={media.stream} muted={media.muted} /></div>
      {!early && <Button className="mt-4" size="lg" fullWidth disabled={media.state !== "ready"} onClick={() => setJoined(true)}>{t("Join the visit", "ভিজিটে যোগ দিন")}</Button>}
      <p className="mt-5 text-body-2 text-text-secondary">{t(`If video doesn't work, the doctor phones you on ${phoneText(v.phone)}.`, `ভিডিও না চললে চিকিৎসক ${phoneText(v.phone)} নম্বরে ফোন করবেন।`)}</p>
      <p className="mt-1 text-body-2 text-text-secondary">{t("Only you and the doctor are in the call. It isn't recorded.", "কলে শুধু আপনি ও চিকিৎসক থাকেন। রেকর্ড করা হয় না।")}</p>
    </main>
  );
}

function Frame({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[480px] flex-col gap-5 px-4 pb-16 pt-10" aria-live="polite">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">{title}</h1>
        {sub && <p className="mt-2 text-body-1 text-text-secondary">{sub}</p>}
      </div>
      {children}
    </main>
  );
}

/** Shows that the microphone hears them. */
function SoundMeter({ stream, muted }: { stream: MediaStream | null; muted: boolean }) {
  const { t } = useLang();
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!stream?.getAudioTracks().length || typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(an);
    const data = new Uint8Array(an.fftSize);
    const timer = setInterval(() => {
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      an.getByteTimeDomainData(data);
      let peak = 0;
      for (const x of data) peak = Math.max(peak, Math.abs(x - 128));
      if (bar.current) bar.current.style.width = `${Math.min(100, peak * 2.5)}%`;
    }, 120);
    return () => { clearInterval(timer); void ctx.close(); };
  }, [stream]);
  if (!stream) return null;
  return (
    <span className="flex items-center gap-2 text-body-3 text-text-secondary">
      {t("Sound", "শব্দ")}
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-background-tertiary" aria-hidden><span ref={bar} className={muted ? "hidden" : "block h-full w-0 rounded-full bg-status-success-base transition-[width] duration-100"} /></span>
    </span>
  );
}
