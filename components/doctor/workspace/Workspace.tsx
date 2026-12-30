"use client";
// The doctor's day on one screen: the queue on the left, the open patient
// (prescription + history) on the right. On a phone, the queue and the
// patient are two views of the same page.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Stethoscope } from "lucide-react";
import { Button, EmptyState, FeaturedIcon, useToast } from "@/components/ds";
import { deskError } from "@/components/desk/shared";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { isoDate } from "@/lib/doctor/format";
import type { Visit, VisitStatus } from "@/lib/doctor/types";
import { VISITS_CHANGED } from "../NewVisitModal";
import { Consultation } from "./Consultation";
import { nextUp, Queue } from "./Queue";
import { SetupChecklist } from "../SetupChecklist";
import type { SaveMode } from "./RxWriter";

export function Workspace() {
  const router = useRouter();
  const params = useSearchParams();
  const { show } = useToast();
  const { t, lang } = useLang();
  const visitId = params.get("visit");
  const patientId = params.get("patient");
  const today = isoDate();

  const [date, setDate] = useState(today);
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [extra, setExtra] = useState<Visit | null>(null);

  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    fetch(`/api/doctor/visits?date=${date}`)
      .then((r) => (r.ok ? r.json() : { visits: null }))
      .then((j) => live && setVisits((v) => j.visits ?? v ?? []))
      .catch(() => live && setVisits((v) => v ?? []));
    return () => {
      live = false;
    };
  }, [date, tick]);

  const changeDate = (d: string) => {
    setVisits(null);
    setDate(d);
  };

  // New walk-ins, and online bookings arriving during the day.
  useEffect(() => {
    window.addEventListener(VISITS_CHANGED, reload);
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 45_000);
    return () => {
      window.removeEventListener(VISITS_CHANGED, reload);
      clearInterval(t);
    };
  }, [reload]);

  const inList = visitId ? visits?.find((v) => v.id === visitId) ?? null : null;
  const selected = inList ?? (visitId && extra?.id === visitId ? extra : null);

  // A visit opened from another page (another day): fetch it.
  useEffect(() => {
    if (!visitId || !visits || inList || extra?.id === visitId) return;
    let live = true;
    fetch(`/api/doctor/visits/${visitId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && j?.visit && setExtra(j.visit));
    return () => {
      live = false;
    };
  }, [visitId, visits, inList, extra]);

  // Opened a patient (search / scan) who is already in today's queue: open that visit.
  useEffect(() => {
    if (!patientId || !visits || date !== today) return;
    const v = visits.find((x) => x.patient?.id === patientId && x.status !== "cancelled" && x.status !== "no-show");
    if (v) router.replace(`/doctor?visit=${v.id}`);
  }, [patientId, visits, date, today, router]);

  const open = (v: Visit) => router.push(`/doctor?visit=${v.id}`);

  const replaceVisit = (v: Visit) => {
    setVisits((list) => {
      if (!list) return list;
      if (v.date !== date) return list.filter((x) => x.id !== v.id);
      return list.some((x) => x.id === v.id) ? list.map((x) => (x.id === v.id ? { ...x, ...v, has_rx: v.has_rx ?? x.has_rx } : x)) : [...list, v];
    });
    if (v.date !== date) setExtra(v);
  };

  const setStatus = async (v: Visit, status: VisitStatus) => {
    replaceVisit({ ...v, status });
    const res = await fetch(`/api/doctor/visits/${v.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      replaceVisit(v);
      show({ status: "error", title: deskError(lang, j.error) });
      return null;
    }
    replaceVisit({ ...j.visit, has_rx: v.has_rx });
    return j.visit as Visit;
  };

  /** Everything else the chamber can do to a visit (see lib/booking/desk). */
  const act = async (v: Visit, action: string) => {
    const res = await fetch(`/api/doctor/visits/${v.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    const j = await res?.json().catch(() => ({}));
    if (!res?.ok) return void show({ status: "error", title: deskError(lang, j?.error) });
    replaceVisit({ ...j.visit, has_rx: v.has_rx });
  };
  const refreshVisit = async (id: string) => {
    const r = await fetch(`/api/doctor/visits/${id}`, { cache: "no-store" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok && j?.visit) replaceVisit(j.visit);
    else reload();
  };

  const callNext = async (except?: string) => {
    const n = nextUp((visits ?? []).filter((v) => v.id !== except));
    if (!n) {
      show({ status: "success", title: t("Queue is clear", "তালিকা শেষ"), description: t("No one else is waiting.", "আর কেউ অপেক্ষায় নেই।") });
      router.push("/doctor");
      return;
    }
    open(n);
    await setStatus(n, "in-consultation");
  };

  const onSaved = (v: Visit, mode: SaveMode) => {
    replaceVisit(v);
    if (mode === "next") void callNext(v.id);
    else if (!visitId) router.replace(`/doctor?visit=${v.id}`);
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
              onBack={() => router.push("/doctor")}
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
              secondary={<Button variant="secondary" leftIcon={<Plus size={18} aria-hidden />} onClick={() => router.push("/doctor?new=1")}>{t("New visit", "নতুন ভিজিট")}</Button>}
            />
            <SetupChecklist />
          </div>
        )}
      </section>
    </div>
  );
}
