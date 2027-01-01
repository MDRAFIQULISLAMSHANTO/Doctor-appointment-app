"use client";
// The camera and microphone, and the dark screen they show on. Shared by the
// patient's and the doctor's side of a video visit.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";

export type Media = {
  stream: MediaStream | null;
  state: "asking" | "ready" | "blocked";
  muted: boolean;
  cameraOff: boolean;
  hasCamera: boolean;
  toggleMute: () => void;
  toggleCamera: () => void;
  ask: () => void;
};

async function open() {
  const audio = { echoCancellation: true, noiseSuppression: true };
  // Small enough for a mobile connection, sharp enough to see a face.
  const video = { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video });
  } catch (e) {
    // Not allowed means not allowed. No camera, or another app is using it:
    // sound alone is still a visit.
    if (e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError")) throw e;
    return navigator.mediaDevices.getUserMedia({ audio });
  }
}

export function useMedia(on: boolean): Media {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState<Media["state"]>("asking");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [asked, setAsked] = useState(0);
  const again = useRef(0);

  useEffect(() => {
    if (!on) return;
    let live = true;
    let mine: MediaStream | null = null;
    Promise.resolve()
      .then(open)
      .then((s) => {
        mine = s;
        if (!live) return s.getTracks().forEach((t) => t.stop());
        // Unplugged, or taken by a phone call: open it again, at most a few times.
        s.getTracks().forEach((track) => track.addEventListener("ended", () => {
          if (live && again.current++ < 3) setTimeout(() => { if (live) setAsked((n) => n + 1); }, 1000);
        }));
        setStream(s);
        setState("ready");
        setMuted(false);
        setCameraOff(false);
      })
      .catch(() => { if (live) setState("blocked"); });
    return () => {
      live = false;
      mine?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [on, asked]);

  const ask = useCallback(() => { again.current = 0; setState("asking"); setAsked((n) => n + 1); }, []);
  const toggleMute = () => {
    stream?.getAudioTracks().forEach((t) => { t.enabled = muted; });
    setMuted(!muted);
  };
  const toggleCamera = () => {
    stream?.getVideoTracks().forEach((t) => { t.enabled = cameraOff; });
    setCameraOff(!cameraOff);
  };
  return { stream, state, muted, cameraOff, hasCamera: !!stream?.getVideoTracks().length, toggleMute, toggleCamera, ask };
}

const initialsOf = (name: string) => name.replace(/^Dr\.?\s*/i, "").trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "?";

/** One person's picture, or their initials while there is none. */
export function Screen({ stream, name, label, own, showVideo = true, small, className, children }: {
  stream: MediaStream | null; name: string; label: string; own?: boolean; showVideo?: boolean; small?: boolean; className?: string; children?: ReactNode;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const { t } = useLang();
  useEffect(() => {
    const v = ref.current;
    if (!v || v.srcObject === stream) return;
    v.srcObject = stream;
    // A phone may refuse to start sound until the page is tapped.
    if (stream) v.play().then(() => setBlocked(false)).catch((e) => { if (e?.name === "NotAllowedError") setBlocked(true); });
  }, [stream]);
  const visible = !!stream && playing && showVideo;
  return (
    <div className={cx("relative grid place-items-center overflow-hidden bg-[#171717] text-white", small ? "rounded-12" : "rounded-20", className)}>
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={own}
        onResize={(e) => setPlaying(e.currentTarget.videoWidth > 0)}
        onPlaying={(e) => setPlaying(e.currentTarget.videoWidth > 0)}
        onEmptied={() => setPlaying(false)}
        aria-label={label}
        className={cx("absolute inset-0 size-full object-cover", own && "-scale-x-100", !visible && "opacity-0")}
      />
      {!visible && <span className={cx("grid place-items-center rounded-full bg-[#333] font-semibold", small ? "size-9 text-label-4" : "size-20 text-h4")} aria-hidden>{initialsOf(name)}</span>}
      <span className={cx("absolute bottom-2 left-3 max-w-[85%] truncate text-body-3", visible && "rounded-6 bg-black/50 px-1.5")}>{label}</span>
      {blocked && (
        <button type="button" className="absolute inset-0 grid place-items-center bg-black/60 text-label-2 font-medium" onClick={() => ref.current?.play().then(() => setBlocked(false)).catch(() => {})}>
          {t("Tap to hear and see", "শুনতে ও দেখতে চাপুন")}
        </button>
      )}
      {children}
    </div>
  );
}

export function MediaButtons({ media, children, size = "sm" }: { media: Media; children?: ReactNode; size?: "sm" | "xs" }) {
  const { t } = useLang();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size={size} variant="secondary" disabled={!media.stream} aria-pressed={media.muted} leftIcon={media.muted ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />} onClick={media.toggleMute}>
        {media.muted ? t("Unmute", "শব্দ চালু করুন") : t("Mute", "শব্দ বন্ধ করুন")}
      </Button>
      {(media.hasCamera || !media.stream) && (
        <Button size={size} variant="secondary" disabled={!media.stream} aria-pressed={media.cameraOff} leftIcon={media.cameraOff ? <VideoOff size={16} aria-hidden /> : <Video size={16} aria-hidden />} onClick={media.toggleCamera}>
          {media.cameraOff ? t("Turn camera on", "ক্যামেরা চালু করুন") : t("Turn camera off", "ক্যামেরা বন্ধ করুন")}
        </Button>
      )}
      {children}
    </div>
  );
}
