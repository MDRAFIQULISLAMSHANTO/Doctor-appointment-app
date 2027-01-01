"use client";
// The doctor's day on one screen: the queue on the left, the open patient
// (prescription + history) on the right. On a phone, the queue and the
// patient are two views of the same page.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Stethoscope } from "lucide-react";
import { Button, EmptyState, FeaturedIcon, useToast } from "@/components/ds";
import { deskError, NO_INTERNET } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { isoDate } from "@/lib/doctor/format";
import type { Visit, VisitStatus } from "@/lib/doctor/types";
import { dayOf, overlay, walkInVisit } from "@/lib/offline/overlay";
import { ageOf, change, load, peek, remember, SYNCED, useOffline, type Reply } from "@/lib/offline/store";
import { CAN_WAIT } from "@/lib/offline/types";
import { useDoctor } from "../DoctorContext";
import { VISITS_CHANGED } from "../NewVisitModal";
import { Consultation } from "./Consultation";
import { goTo } from "./goTo";
import { isOpen, nextUp, Queue } from "./Queue";
import { SetupChecklist } from "../SetupChecklist";
import type { SaveMode } from "./RxWriter";

const isLocal = (id: string) => id.startsWith("local:");
function moveDraft(from: string, to: string) {
  try {
    const draft = localStorage.getItem(`rx:${from}`);
    if (draft) localStorage.setItem(`rx:${to}`, draft);
    localStorage.removeItem(`rx:${from}`);
  } catch { /* no drafts on this device */ }
}
async function patch(id: string, body: Record<string, unknown>): Promise<Reply> {
  const res = await fetch(`/api/doctor/visits/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return { ok: !!res?.ok, status: res?.status ?? 0, json: res ? await res.json().catch(() => ({})) : { error: NO_INTERNET } };
}

/** Earlier visits of today's patients, kept one by one in quiet moments for when the internet drops. */
let keeping = false;
async function keepHistories(visits: Visit[]) {
  if (keeping || !peek().online) return;
  keeping = true;
  try {
    for (const v of visits.filter(isOpen).slice(0, 60)) {
      const url = v.patient?.id ? `/api/doctor/patients/${v.patient.id}` : "";
      if (!url || (await ageOf(url)) < 30 * 60_000) continue;
      await new Promise((r) => setTimeout(r, 700));
      if (!peek().online) break;
      await load(url).catch(() => {});
    }
  } finally {
    keeping = false;
  }
}

export function Workspace() {
  const params = useSearchParams();
  const { show } = useToast();
  const { t, lang } = useLang();
  const visitId = params.get("visit");
  const patientId = params.get("patient");
  const today = isoDate();

  const [date, setDate] = useState(today);
  const [fetched, setVisits] = useState<Visit[] | null>(null);
  const { queue, online } = useOffline();
  const { doctor } = useDoctor();
  // Work still on this device shows as if it were sent.
  const visits = useMemo(() => fetched && overlay(fetched, queue, (c): Visit | null => (dayOf(c) === date ? walkInVisit(c, doctor.fees) : null)), [fetched, queue, date, doctor.fees]);
  const [extra, setExtra] = useState<Visit | null>(null);

  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    load<{ visits: Visit[] }>(`/api/doctor/visits?date=${date}`, { main: date === isoDate() })
      .then((j) => {
        if (!live) return;
        setVisits(j.visits);
        if (date === isoDate()) keepHistories(j.visits);
      })
      .catch(() => live && setVisits((v) => v ?? []));
    return () => {
      live = false;
    };
  }, [date, tick]);

  useEffect(() => {
    if (visits && date === today) remember(visits.map((v) => ({ id: v.id, name: v.patient?.name ?? "", serial: v.serial_number, session: v.session ?? 1, today: true })), Math.max(1, ...visits.filter((v) => v.status !== "scheduled").map((v) => v.session ?? 1)));
  }, [visits, date, today]);

  const changeDate = (d: string) => {
    setVisits(null);
    setDate(d);
  };

  // New walk-ins, and online bookings arriving during the day.
  useEffect(() => {
    window.addEventListener(VISITS_CHANGED, reload);
    window.addEventListener(SYNCED, reload);
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 45_000);
    return () => {
      window.removeEventListener(VISITS_CHANGED, reload);
      window.removeEventListener(SYNCED, reload);
      clearInterval(t);
    };
  }, [reload]);

  const inList = visitId ? visits?.find((v) => v.id === visitId) ?? null : null;
  const selected = inList ?? (visitId && extra?.id === visitId ? extra : null);

  // A visit opened from another page (another day): fetch it.
  useEffect(() => {
    if (!visitId || !visits || inList || !online || (extra?.id === visitId && !isLocal(visitId))) return;
    let live = true;
    fetch(`/api/doctor/visits/${visitId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!live || !j?.visit) return;
        // Made offline, and saved since: its own address from now on, draft and all.
        if (j.visit.id !== visitId) {
          moveDraft(visitId, j.visit.id);
          goTo(`/doctor?visit=${j.visit.id}`, true);
        }
        setExtra(j.visit);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visitId, visits, inList, extra, online]);

  // Opened a patient (search / scan) who is already in today's queue: open that visit.
  useEffect(() => {
    if (!patientId || !visits || date !== today) return;
    const v = visits.find((x) => x.patient?.id === patientId && x.status !== "cancelled" && x.status !== "no-show");
    if (v) goTo(`/doctor?visit=${v.id}`, true);
  }, [patientId, visits, date, today]);

  const open = (v: Visit) => {
    if (isLocal(v.id)) setExtra(v);
    goTo(`/doctor?visit=${v.id}`);
  };

  const replaceVisit = (v: Visit) => {
    if (isLocal(v.id)) return setExtra(v);
    setVisits((list) => {
      if (!list) return list;
      if (v.date !== date) return list.filter((x) => x.id !== v.id);
      return list.some((x) => x.id === v.id) ? list.map((x) => (x.id === v.id ? { ...x, ...v, has_rx: v.has_rx ?? x.has_rx } : x)) : [...list, v];
    });
    if (v.date !== date) setExtra(v);
  };

  const setStatus = async (v: Visit, status: VisitStatus) => {
    replaceVisit({ ...v, status });
    // Cancelling, and bringing a booking back, reach the patient at once: they need the internet.
    const now = status === "cancelled" || v.status === "cancelled";
    const r = now ? await patch(v.id, { status }) : await change("visit", { id: v.id, status });
    if (!r.ok) {
      replaceVisit(v);
      show({ status: "error", title: deskError(lang, r.json.error) });
      return;
    }
    if (!r.json.queued) await refreshVisit(v.id);
  };

  /** Everything else the chamber can do to a visit (see lib/booking/desk). */
  const act = async (v: Visit, action: string) => {
    const r = (CAN_WAIT as readonly string[]).includes(action) ? await change("visit", { id: v.id, action }) : await patch(v.id, { action });
    if (!r.ok) return void show({ status: "error", title: deskError(lang, r.json.error) });
    if (!r.json.queued) await refreshVisit(v.id);
  };
  const refreshVisit = async (id: string) => {
    const r = await fetch(`/api/doctor/visits/${id}`, { cache: "no-store" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok && j?.visit) replaceVisit(j.visit);
    else if (!isLocal(id)) reload();
  };

  const callNext = async (except?: string) => {
    const n = nextUp((visits ?? []).filter((v) => v.id !== except));
    if (!n) {
      show({ status: "success", title: t("Queue is clear", "তালিকা শেষ"), description: t("No one else is waiting.", "আর কেউ অপেক্ষায় নেই।") });
      goTo("/doctor");
      return;
    }
    open(n);
    await setStatus(n, "in-consultation");
  };

  const onSaved = (v: Visit, mode: SaveMode) => {
    replaceVisit(v);
    if (mode === "next") void callNext(v.id);
    else if (!visitId) goTo(`/doctor?visit=${v.id}`, true);
  };

  const hasSelection = !!(visitId || patientId);
  const hasNext = useMemo(() => date === today && !!nextUp((visits ?? []).filter((v) => v.id !== visitId)), [visits, visitId, date, today]);
  const waitingNext = visits && date === today ? nextUp(visits) : null;

  return (
    <div className="lg:flex lg:h-[calc(100dvh-56px)]">
      <section aria-label="Queue" className={cx("bg-background-secondary lg:w-[300px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-border-tertiary", hasSelection && "max-lg:hidden")}>
        <Queue
          date={date}
          onDate={changeDate}
          visits={visits}
          selectedId={visitId}
          onOpen={open}
          onCallNext={() => void callNext()}
          onCheckIn={(v) => void setStatus(v, "checked-in")}
          onChanged={reload}
        />
      </section>

      <section aria-label="Consultation" className={cx("min-w-0 flex-1 bg-background-primary lg:overflow-y-auto", !hasSelection && "max-lg:hidden")}>
        {hasSelection ? (
          visitId && !selected ? (
            <div className="p-8 text-center text-body-2 text-text-secondary">{t("Opening…", "খোলা হচ্ছে…")}</div>
          ) : (
            <Consultation
              key={visitId ?? `p:${patientId}`}
              visit={selected}
              patientId={selected ? null : patientId}
              hasNext={hasNext}
              onBack={() => goTo("/doctor")}
              onSaved={onSaved}
              onStatus={(v, s) => void setStatus(v, s)}
              onAction={(v, a) => void act(v, a)}
              onRefresh={(v) => void refreshVisit(v.id)}
            />
          )
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-6 px-6 py-8">
            <EmptyState
              icon={<FeaturedIcon icon={<Stethoscope aria-hidden />} color="brand" style="ring" size="lg" />}
              title={waitingNext ? t("Ready for the next patient", "পরের রোগীর জন্য প্রস্তুত") : t("Pick a patient", "একজন রোগী বেছে নিন")}
              description={
                <>
                  {t("Choose someone from the queue, or press", "তালিকা থেকে কাউকে বেছে নিন, বা")} <kbd className="rounded-4 border border-border-secondary px-1 text-label-4">/</kbd> {t("to search by Patient ID, phone or name. A barcode scanner works in the search box too.", "চেপে রোগী আইডি, ফোন বা নাম দিয়ে খুঁজুন। বারকোড স্ক্যানারও চলে।")}
                </>
              }
              primary={waitingNext ? <Button onClick={() => void callNext()}>{t("Call next", "পরের জনকে ডাকুন")} · {waitingNext.patient?.name ?? t("patient", "রোগী")}</Button> : undefined}
              secondary={<Button variant="secondary" leftIcon={<Plus size={18} aria-hidden />} onClick={() => goTo("/doctor?new=1")}>{t("New visit", "নতুন ভিজিট")}</Button>}
            />
            <SetupChecklist />
          </div>
        )}
      </section>
    </div>
  );
}
