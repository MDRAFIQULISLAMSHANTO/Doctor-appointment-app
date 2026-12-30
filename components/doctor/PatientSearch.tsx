"use client";
// One search box for every way a doctor knows their patient: Patient ID, the
// barcode on an old prescription (a USB scanner types the ID and presses
// Enter), phone or name. Only this doctor's own patients are searched. "/" or Ctrl+K focuses it from anywhere.
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ScanLine, Search, X } from "lucide-react";
import { Modal, Spinner, useToast } from "@/components/ds";
import { cx } from "@/lib/cx";
import { useLang } from "@/components/i18n/LangProvider";
import { ageSexLabel } from "@/lib/i18n";
import { initials, phoneLabel } from "@/lib/doctor/format";
import type { Patient } from "@/lib/doctor/types";

type Hit = Patient & { linked: boolean };
const CODE_RE = /^P\d{4,}$/i;
const noSubscribe = () => () => {};
const hasDetector = () => "BarcodeDetector" in window;

async function searchPatients(q: string, signal?: AbortSignal): Promise<Hit[]> {
  const res = await fetch(`/api/doctor/search?q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) return [];
  const json = await res.json();
  return json.patients ?? [];
}

export function PatientSearch({ className, autoFocus }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const { show } = useToast();
  const { t, lang } = useLang();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [scanOpen, setScanOpen] = useState(false);
  const canScan = useSyncExternalStore(noSubscribe, hasDetector, () => false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inflight = useRef<AbortController | null>(null);

  const openPatient = useCallback(
    (p: Hit) => {
      setOpen(false);
      setQ("");
      setHits([]);
      setLoading(false);
      inputRef.current?.blur();
      router.push(`/doctor?patient=${p.id}`);
    },
    [router],
  );

  // Exact ID (typed or scanned): open straight away when it matches one patient.
  const openByCode = useCallback(
    async (code: string) => {
      setLoading(true);
      const found = await searchPatients(code.toUpperCase());
      setLoading(false);
      const exact = found.find((p) => p.patient_code?.toUpperCase() === code.toUpperCase());
      if (exact) openPatient(exact);
      else show({ status: "warning", title: t(`${code.toUpperCase()} isn't one of your patients`, `${code.toUpperCase()} আপনার রোগী নন`), description: t("Check the number, or add them with New visit using their phone.", "নম্বরটি দেখুন, বা ফোন নম্বর দিয়ে নতুন ভিজিটে যোগ করুন।") });
    },
    [openPatient, show, t],
  );

  // Focus shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced search, started from typing (not from an effect).
  const onType = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    inflight.current?.abort();
    const term = value.trim();
    if (term.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      const ctrl = new AbortController();
      inflight.current = ctrl;
      try {
        const found = await searchPatients(term, ctrl.signal);
        setHits(found);
        setActive(0);
        setOpen(true);
      } catch {
        /* aborted */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 180);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(hits.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const term = q.trim();
      if (CODE_RE.test(term.replace(/\s/g, ""))) void openByCode(term.replace(/\s/g, ""));
      else if (hits[active]) openPatient(hits[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const showList = open && q.trim().length >= 2;

  return (
    <div className={cx("relative", className)}>
      <div className="flex h-10 items-center gap-2 rounded-control border border-border-secondary bg-background-primary pl-3 pr-1 transition-colors focus-within:border-brand-base focus-within:ring-2 focus-within:ring-brand-subtle hover:border-border-primary">
        <Search size={18} className="shrink-0 text-icon-secondary" aria-hidden />
        <input
          ref={inputRef}
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => onType(e.target.value)}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          placeholder={t("Search patient: ID, phone or name", "রোগী খুঁজুন: আইডি, ফোন বা নাম")}
          aria-label={t("Search patients by ID, barcode, phone or name", "আইডি, বারকোড, ফোন বা নাম দিয়ে রোগী খুঁজুন")}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-body-2 text-text-primary outline-none placeholder:text-text-tertiary focus-visible:shadow-none"
        />
        {loading && <Spinner size={16} />}
        {q && !loading && (
          <button type="button" onClick={() => onType("")} className="grid size-8 place-items-center rounded-control text-icon-secondary hover:bg-background-hover" aria-label={t("Clear search", "মুছুন")}>
            <X size={16} aria-hidden />
          </button>
        )}
        {!q && (
          <kbd className="hidden rounded-6 border border-border-tertiary px-1.5 text-tiny text-text-tertiary lg:inline" aria-hidden>
            /
          </kbd>
        )}
        {canScan && (
          <button type="button" onClick={() => setScanOpen(true)} className="grid size-8 place-items-center rounded-control text-icon-secondary hover:bg-background-hover hover:text-text-brand" aria-label={t("Scan a prescription barcode with the camera", "ক্যামেরা দিয়ে প্রেসক্রিপশনের বারকোড স্ক্যান করুন")} title={t("Scan barcode", "বারকোড স্ক্যান")}>
            <ScanLine size={18} aria-hidden />
          </button>
        )}
      </div>

      {showList && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-12 z-[var(--z-index-dropdown)] max-h-96 overflow-y-auto rounded-12 border border-border-tertiary bg-background-primary p-1 shadow-layered-md">
          {hits.length === 0 && !loading && (
            <li className="px-3 py-3 text-body-2 text-text-secondary">
              {t("No patient found. Try the phone number, or add them with New visit.", "রোগী পাওয়া যায়নি। ফোন নম্বর দিয়ে দেখুন, বা নতুন ভিজিটে যোগ করুন।")}
            </li>
          )}
          {hits.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => openPatient(p)}
              onMouseEnter={() => setActive(i)}
              className={cx("flex cursor-pointer items-center gap-3 rounded-10 px-3 py-2", i === active ? "bg-background-hover" : "")}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-control bg-brand-subtle text-label-4 font-semibold text-text-brand" aria-hidden>
                {initials(p.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label-3 font-medium text-text-primary">{p.name}</span>
                <span className="block truncate text-body-3 text-text-secondary">
                  {[phoneLabel(p.phone), ageSexLabel(lang, p.age, p.gender)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="flex flex-col items-end gap-0.5">
                {p.patient_code && <span className="font-mono text-label-4 text-text-secondary">{p.patient_code}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canScan && scanOpen && <CameraScan open onClose={() => setScanOpen(false)} onCode={(c) => { setScanOpen(false); void openByCode(c); }} />}
    </div>
  );
}

// Minimal typing for the browser's BarcodeDetector (Chrome on Android, Edge, etc.).
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts?: { formats?: string[] }) => Detector;

// Mounted only while open, so it always starts fresh.
function CameraScan({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const { t } = useLang();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  // Keep the latest callback without restarting the camera on every render.
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  });

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    (async () => {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
        const detector = new Ctor({ formats: ["code_128", "qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = videoRef.current;
        if (!v || stop) return;
        v.srcObject = stream;
        await v.play();
        const tick = async () => {
          if (stop) return;
          try {
            const codes = await detector.detect(v);
            const hit = codes.map((c) => c.rawValue.trim()).find((c) => CODE_RE.test(c));
            if (hit) return onCodeRef.current(hit);
          } catch {
            /* frame not ready */
          }
          timer = setTimeout(tick, 250);
        };
        void tick();
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={t("Scan prescription barcode", "প্রেসক্রিপশনের বারকোড স্ক্যান")} description={t("Hold the barcode on the prescription inside the frame.", "প্রেসক্রিপশনের বারকোডটি ফ্রেমের ভেতরে ধরুন।")}>
      <div className="relative mt-2 overflow-hidden rounded-12 bg-black">
        <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full object-cover" />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-20 -translate-y-1/2 rounded-10 border-2 border-white/80" aria-hidden />
      </div>
      {failed && <p className="mt-3 text-body-2 text-status-error-dark">{t("The camera couldn't start. Allow camera access, or type the Patient ID instead.", "ক্যামেরা চালু হয়নি। ক্যামেরার অনুমতি দিন, বা রোগীর আইডি লিখুন।")}</p>}
    </Modal>
  );
}
