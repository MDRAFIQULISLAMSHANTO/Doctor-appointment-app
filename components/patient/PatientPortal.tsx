"use client";
// The patient portal: one calm page per job. Home (Patient ID card, next
// visit, latest prescription, book again), Visits, Prescriptions (view and
// print), Family (records added with the code printed on a prescription) and
// Account. All data comes from /api/patient/*, filtered on the server.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, FileText, Home, LogOut, Phone, Plus, Printer, Trash2, User, Users } from "lucide-react";
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, Modal, Select, SkeletonPattern, StatusBadge, TextInput, useToast } from "@/components/ds";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Barcode } from "@/components/doctor/Barcode";
import { Logo } from "@/components/Logo";
import { cx } from "@/lib/cx";
import { ageSex, dayLabel, fullDate, isoDate } from "@/lib/doctor/format";
import { printPrescription } from "@/lib/doctor/printRx";
import type { PortalPerson, PortalRx, PortalVisit } from "@/lib/patient/portal";

type Data = { people: PortalPerson[]; visits: PortalVisit[]; prescriptions: PortalRx[]; canAdd: boolean; needsProfile?: boolean };
type Tab = "home" | "visits" | "rx" | "family" | "account";

const TABS: { value: Tab; label: string; icon: React.ReactNode }[] = [
  { value: "home", label: "Home", icon: <Home size={20} aria-hidden /> },
  { value: "visits", label: "Visits", icon: <CalendarDays size={20} aria-hidden /> },
  { value: "rx", label: "Prescriptions", icon: <FileText size={20} aria-hidden /> },
  { value: "family", label: "Family", icon: <Users size={20} aria-hidden /> },
  { value: "account", label: "Account", icon: <User size={20} aria-hidden /> },
];

const STATUS: Record<string, { label: string; type: "completed" | "pending" | "error" | "information" | "disabled" }> = {
  scheduled: { label: "Booked", type: "information" },
  "checked-in": { label: "Checked in", type: "pending" },
  "in-consultation": { label: "With the doctor", type: "pending" },
  "checked-out": { label: "Completed", type: "completed" },
  cancelled: { label: "Cancelled", type: "disabled" },
  "no-show": { label: "Missed", type: "error" },
};
const statusOf = (s: string) => STATUS[s] ?? { label: s, type: "disabled" as const };

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? "Something went wrong. Try again.");
  return j;
}

export function PatientPortal() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [open, setOpen] = useState<PortalRx | null>(null);

  const load = useCallback(() => {
    fetch("/api/patient/portal")
      .then(async (r) => {
        if (r.status === 401) {
          window.location.href = "/login?next=/patient";
          return;
        }
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) throw new Error(j?.error ?? "Couldn't load your records.");
        setData(j);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };
  const me = data?.people.find((p) => p.self) ?? null;
  const nameOf = useMemo(() => new Map((data?.people ?? []).map((p) => [p.id, p.name])), [data]);
  const family = (data?.people.length ?? 0) > 1;

  return (
    <div className="min-h-dvh bg-background-secondary pb-[calc(72px+env(safe-area-inset-bottom))] md:pb-10">
      <header className="sticky top-0 z-20 border-b border-border-tertiary bg-background-primary/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4">
          <Link href="/" aria-label="BookMyDoc home"><Logo size={26} /></Link>
          <nav aria-label="Portal" className="hidden items-center gap-1 md:flex">
            {TABS.map((t) => (
              <button key={t.value} type="button" onClick={() => go(t.value)} aria-current={tab === t.value ? "page" : undefined} className={cx("rounded-control px-3 py-1.5 text-label-3 transition-colors", tab === t.value ? "bg-brand-subtle text-text-brand" : "text-text-secondary hover:bg-background-hover hover:text-text-primary")}>
                {t.label}
              </button>
            ))}
          </nav>
          <SignOut />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-5 md:py-8">
        {error ? (
          <Alert status="error" title="Couldn't load your records" description={error} action={<Button size="xs" variant="secondary" onClick={load}>Try again</Button>} />
        ) : !data ? (
          <div className="flex flex-col gap-4"><SkeletonPattern /></div>
        ) : data.needsProfile ? (
          <Card title="Finish your profile" description="Add your name and phone number to see your visits and prescriptions.">
            <div className="mt-4"><ButtonLink href="/patient/complete-profile">Continue</ButtonLink></div>
          </Card>
        ) : (
          <>
            {tab === "home" && <HomeTab data={data} me={me} nameOf={nameOf} family={family} go={go} openRx={setOpen} reload={load} />}
            {tab === "visits" && <VisitsTab visits={data.visits} nameOf={nameOf} family={family} reload={load} />}
            {tab === "rx" && <RxTab list={data.prescriptions} nameOf={nameOf} family={family} openRx={setOpen} />}
            {tab === "family" && <FamilyTab data={data} reload={load} />}
            {tab === "account" && <AccountTab me={me} reload={load} />}
          </>
        )}
      </main>

      <nav aria-label="Portal" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border-tertiary bg-background-primary pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map((t) => (
          <button key={t.value} type="button" onClick={() => go(t.value)} aria-current={tab === t.value ? "page" : undefined} className={cx("flex h-14 flex-col items-center justify-center gap-0.5 text-tiny font-medium", tab === t.value ? "text-text-brand" : "text-text-tertiary")}>
            {t.icon}
            {t.value === "rx" ? "Rx" : t.label}
          </button>
        ))}
      </nav>

      {open && data && <RxModal rx={open} person={data.people.find((p) => p.id === open.patient_id) ?? null} onClose={() => setOpen(null)} />}
    </div>
  );
}

function SignOut() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      leftIcon={<LogOut size={16} aria-hidden />}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        window.location.href = "/login";
      }}
    >
      Sign out
    </Button>
  );
}

function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-h4 font-semibold text-text-primary md:text-h3">{title}</h1>
        {sub && <p className="mt-1 text-body-2 text-text-secondary">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

const upcomingOf = (visits: PortalVisit[]) => {
  const today = isoDate();
  return visits.filter((v) => v.date >= today && ["scheduled", "checked-in", "in-consultation"].includes(v.status)).sort((a, b) => (a.date + a.time_slot).localeCompare(b.date + b.time_slot));
};

function HomeTab({ data, me, nameOf, family, go, openRx, reload }: { data: Data; me: PortalPerson | null; nameOf: Map<string, string>; family: boolean; go: (t: Tab) => void; openRx: (rx: PortalRx) => void; reload: () => void }) {
  const upcoming = upcomingOf(data.visits);
  const latest = data.prescriptions[0];
  const doctors = [...new Map(data.visits.filter((v) => v.doctor).map((v) => [v.doctor!.id, v.doctor!])).values()].slice(0, 4);
  const first = (me?.name ?? "").split(" ")[0];

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={first ? `Hello, ${first}` : "Your health records"} sub="Your visits and prescriptions from every BookMyDoc doctor, in one place." />

      {me?.patient_code && (
        <section aria-label="Your Patient ID" className="flex flex-col gap-4 rounded-16 border border-border-tertiary bg-background-primary p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-tiny font-semibold uppercase tracking-wide text-text-tertiary">Your Patient ID</p>
            <p className="mt-1 font-mono text-h4 font-semibold tracking-wider text-text-primary">{me.patient_code}</p>
            <p className="mt-1 text-body-3 text-text-secondary">Show this at the front desk; it finds your records in a second.</p>
          </div>
          <div className="rounded-12 bg-white px-4 py-3"><Barcode value={me.patient_code} height={44} width={1.6} /></div>
        </section>
      )}

      <section aria-labelledby="next-visit">
        <h2 id="next-visit" className="mb-2 text-label-2 font-semibold text-text-primary">Next visit</h2>
        {upcoming.length ? (
          <div className="flex flex-col gap-2">
            {upcoming.slice(0, 3).map((v) => <VisitRow key={v.id} v={v} who={family ? nameOf.get(v.patient_id) : undefined} reload={reload} highlight />)}
          </div>
        ) : (
          <div className="rounded-16 border border-dashed border-border-secondary bg-background-primary p-5 text-body-2 text-text-secondary">
            No visit booked.{doctors.length ? " Book again with one of your doctors below." : ""}
          </div>
        )}
      </section>

      {latest && (
        <section aria-labelledby="latest-rx">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="latest-rx" className="text-label-2 font-semibold text-text-primary">Latest prescription</h2>
            <button type="button" onClick={() => go("rx")} className="text-label-4 font-medium text-text-brand hover:underline">All prescriptions</button>
          </div>
          <RxRow rx={latest} who={family ? nameOf.get(latest.patient_id) : undefined} onOpen={() => openRx(latest)} />
        </section>
      )}

      {doctors.length > 0 && (
        <section aria-labelledby="my-doctors">
          <h2 id="my-doctors" className="mb-2 text-label-2 font-semibold text-text-primary">Your doctors</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {doctors.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 rounded-16 border border-border-tertiary bg-background-primary p-4">
                <div className="min-w-0">
                  <p className="truncate text-label-2 font-semibold text-text-primary">{d.name}</p>
                  <p className="truncate text-body-3 text-text-secondary">{[d.specialty, d.hospital].filter(Boolean).join(" · ")}</p>
                </div>
                <ButtonLink href={`/${d.slug}`} size="sm" variant="secondary">Book</ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!data.visits.length && !data.prescriptions.length && (
        <EmptyState
          title="Nothing here yet"
          description="Visits you book and prescriptions your doctor saves will appear here. Have a prescription with a portal code? Add it under Family."
          primary={<Button variant="secondary" onClick={() => go("family")}>Add a record</Button>}
        />
      )}
    </div>
  );
}

function VisitRow({ v, who, reload, highlight }: { v: PortalVisit; who?: string; reload: () => void; highlight?: boolean }) {
  const { show } = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const s = statusOf(v.status);
  const canCancel = v.status === "scheduled" && v.date >= isoDate();

  async function cancel() {
    setBusy(true);
    try {
      await send(`/api/patient/visits/${v.id}`, "DELETE");
      show({ status: "success", title: "Booking cancelled" });
      setConfirm(false);
      reload();
    } catch (e) {
      show({ status: "error", title: "Not cancelled", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cx("flex flex-col gap-3 rounded-16 border bg-background-primary p-4 sm:flex-row sm:items-center", highlight ? "border-border-brand/40" : "border-border-tertiary")}>
      <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-12 bg-background-secondary py-2 text-center max-sm:hidden">
        <span className="text-tiny font-semibold uppercase text-text-tertiary">{new Date(v.date + "T00:00").toLocaleDateString("en-GB", { month: "short" })}</span>
        <span className="text-h5 font-semibold tabular-nums text-text-primary">{Number(v.date.slice(8, 10))}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-label-2 font-semibold text-text-primary">{dayLabel(v.date)} · {v.time_slot}</p>
          <StatusBadge type={s.type} size="sm">{s.label}</StatusBadge>
          {v.serial_number != null && <Badge size="sm">Serial {v.serial_number}</Badge>}
        </div>
        <p className="mt-0.5 truncate text-body-2 text-text-secondary">
          {v.doctor ? `${v.doctor.name}${v.doctor.hospital ? ` · ${v.doctor.hospital}` : ""}` : "Doctor"}
        </p>
        {who && <p className="text-body-3 text-text-tertiary">For {who}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        {v.doctor?.phone && highlight && <ButtonLink href={`tel:${v.doctor.phone}`} size="sm" variant="ghost" leftIcon={<Phone size={15} aria-hidden />}>Call</ButtonLink>}
        {canCancel && <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>Cancel</Button>}
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        type="destructive"
        title="Cancel this booking?"
        description={`${dayLabel(v.date)} at ${v.time_slot}${v.doctor ? ` with ${v.doctor.name}` : ""}. The slot goes back to other patients.`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)}>Keep it</Button>
            <Button variant="destructive" loading={busy} onClick={cancel}>Cancel booking</Button>
          </div>
        }
      />
    </div>
  );
}

function VisitsTab({ visits, nameOf, family, reload }: { visits: PortalVisit[]; nameOf: Map<string, string>; family: boolean; reload: () => void }) {
  const upcoming = upcomingOf(visits);
  const ids = new Set(upcoming.map((v) => v.id));
  const past = visits.filter((v) => !ids.has(v.id));
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Visits" sub={family ? "Everyone in your account." : undefined} />
      {!visits.length ? (
        <EmptyState title="No visits yet" description="Book from your doctor's page; the booking shows up here." />
      ) : (
        <div className="flex flex-col gap-6">
          {upcoming.length > 0 && (
            <section aria-labelledby="up"><h2 id="up" className="mb-2 text-label-2 font-semibold text-text-primary">Upcoming</h2>
              <div className="flex flex-col gap-2">{upcoming.map((v) => <VisitRow key={v.id} v={v} who={family ? nameOf.get(v.patient_id) : undefined} reload={reload} highlight />)}</div>
            </section>
          )}
          {past.length > 0 && (
            <section aria-labelledby="past"><h2 id="past" className="mb-2 text-label-2 font-semibold text-text-primary">Earlier</h2>
              <div className="flex flex-col gap-2">{past.map((v) => <VisitRow key={v.id} v={v} who={family ? nameOf.get(v.patient_id) : undefined} reload={reload} />)}</div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function RxRow({ rx, who, onOpen }: { rx: PortalRx; who?: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-16 border border-border-tertiary bg-background-primary p-4 text-left transition-colors hover:border-border-secondary">
      <span className="grid size-10 shrink-0 place-items-center rounded-12 bg-brand-subtle font-serif text-h6 text-text-brand" aria-hidden>℞</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-label-2 font-semibold text-text-primary">{rx.diagnosis || rx.complaints || "Prescription"}</span>
        <span className="block truncate text-body-3 text-text-secondary">
          {fullDate(rx.date)} · {rx.doctor?.name ?? "Doctor"} · {rx.medicines.length} medicine{rx.medicines.length === 1 ? "" : "s"}
          {who ? ` · ${who}` : ""}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-icon-tertiary" aria-hidden />
    </button>
  );
}

function RxTab({ list, nameOf, family, openRx }: { list: PortalRx[]; nameOf: Map<string, string>; family: boolean; openRx: (rx: PortalRx) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Prescriptions" sub="Open one to read it or print a copy." />
      {!list.length ? (
        <EmptyState title="No prescriptions yet" description="When your doctor saves a prescription, it appears here." />
      ) : (
        <div className="flex flex-col gap-2">{list.map((rx) => <RxRow key={rx.id} rx={rx} who={family ? nameOf.get(rx.patient_id) : undefined} onOpen={() => openRx(rx)} />)}</div>
      )}
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-tiny font-semibold uppercase tracking-wide text-text-tertiary">{title}</h3>
      <div className="whitespace-pre-line text-body-2 text-text-primary">{children}</div>
    </section>
  );
}

function RxModal({ rx, person, onClose }: { rx: PortalRx; person: PortalPerson | null; onClose: () => void }) {
  const v = rx.vitals ?? {};
  const vitals = [v.bp && `BP ${v.bp}`, v.pulse && `Pulse ${v.pulse}`, v.temp && `Temp ${v.temp}°F`, v.weight && `Weight ${v.weight} kg`, v.spo2 && `SpO₂ ${v.spo2}%`].filter(Boolean).join(" · ");
  const print = () =>
    rx.doctor &&
    person &&
    printPrescription(rx.doctor, { id: person.id, patient_code: person.patient_code, name: person.name, phone: person.phone, age: person.age, gender: person.gender }, {
      date: rx.date,
      complaints: rx.complaints,
      diagnosis: rx.diagnosis,
      investigations: rx.investigations,
      advice: rx.advice,
      notes: rx.notes,
      medicines: rx.medicines,
      vitals: rx.vitals,
      next_appointment_date: rx.next_appointment_date,
    });
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={rx.doctor?.name ?? "Prescription"}
      description={[fullDate(rx.date), person?.name, rx.doctor?.specialty].filter(Boolean).join(" · ")}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {rx.file_url && <ButtonLink href={rx.file_url} target="_blank" rel="noreferrer" variant="secondary">Open file</ButtonLink>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {rx.doctor && person && <Button leftIcon={<Printer size={16} aria-hidden />} onClick={print}>Print or save PDF</Button>}
        </div>
      }
    >
      <div className="flex flex-col gap-4 py-1">
        {rx.complaints && <Block title="Complaints">{rx.complaints}</Block>}
        {vitals && <Block title="On examination">{vitals}</Block>}
        {rx.diagnosis && <Block title="Diagnosis">{rx.diagnosis}</Block>}
        {rx.medicines.length > 0 && (
          <section>
            <h3 className="mb-1 text-tiny font-semibold uppercase tracking-wide text-text-tertiary">Medicines</h3>
            <ol className="flex flex-col divide-y divide-border-tertiary rounded-12 border border-border-tertiary">
              {rx.medicines.map((m, i) => (
                <li key={i} className="px-3.5 py-2.5">
                  <p className="text-label-3 font-semibold text-text-primary">{i + 1}. {m.name} {m.dosage && <span className="font-normal text-text-secondary">{m.dosage}</span>}</p>
                  <p className="text-body-3 text-text-secondary">{[m.frequency, m.instructions, m.duration].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
        {rx.investigations && <Block title="Tests">{rx.investigations}</Block>}
        {rx.advice && <Block title="Advice">{rx.advice}</Block>}
        {rx.notes && <Block title="Notes">{rx.notes}</Block>}
        {rx.next_appointment_date && <Block title="Next visit">{fullDate(rx.next_appointment_date)}</Block>}
      </div>
    </Modal>
  );
}

function FamilyTab({ data, reload }: { data: Data; reload: () => void }) {
  const { show } = useToast();
  const [code, setCode] = useState("");
  const [portal, setPortal] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<PortalPerson | null>(null);

  async function add() {
    setBusy(true);
    try {
      await send("/api/patient/records", "POST", { patient_code: code, portal_code: portal });
      show({ status: "success", title: "Record added" });
      setCode("");
      setPortal("");
      reload();
    } catch (e) {
      show({ status: "error", title: "Not added", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!removing) return;
    try {
      await send(`/api/patient/records?id=${encodeURIComponent(removing.id)}`, "DELETE");
      show({ status: "success", title: `${removing.name} removed` });
      setRemoving(null);
      reload();
    } catch (e) {
      show({ status: "error", title: "Not removed", description: (e as Error).message });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Family" sub="Keep your children's or parents' records with yours. Each person keeps their own Patient ID." />
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 rounded-16 border border-border-tertiary bg-background-primary p-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 truncate text-label-2 font-semibold text-text-primary">{p.name} {p.self && <Badge size="sm" color="brand">You</Badge>}</p>
              <p className="text-body-3 text-text-secondary">{[p.patient_code, ageSex(p)].filter(Boolean).join(" · ")}</p>
            </div>
            {!p.self && <Button size="xs" variant="ghost" iconOnly label={`Remove ${p.name}`} leftIcon={<Trash2 size={16} />} onClick={() => setRemoving(p)} />}
          </li>
        ))}
      </ul>

      <Card title="Add a record" description="At the bottom of a prescription from your clinic you'll find the Patient ID and a portal code. Enter both to add that person here.">
        {data.canAdd ? (
          <form
            className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <TextInput label="Patient ID" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="P100231" autoComplete="off" />
            <TextInput label="Portal code" value={portal} onChange={(e) => setPortal(e.target.value.toUpperCase())} placeholder="10 letters and numbers" autoComplete="off" />
            <Button htmlType="submit" leftIcon={<Plus size={16} aria-hidden />} loading={busy} disabled={!code.trim() || !portal.trim()}>Add</Button>
          </form>
        ) : (
          <p className="mt-3 text-body-2 text-text-secondary">This will be available shortly.</p>
        )}
      </Card>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        type="destructive"
        title={`Remove ${removing?.name ?? ""}?`}
        description="Their records stay safe with the clinic. You can add them again with a new portal code from their next prescription."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemoving(null)}>Keep</Button>
            <Button variant="destructive" onClick={remove}>Remove</Button>
          </div>
        }
      />
    </div>
  );
}

function AccountTab({ me, reload }: { me: PortalPerson | null; reload: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Account" />
      {me && <ProfileCard me={me} reload={reload} />}
      <EmailCard />
      <PasswordCard />
    </div>
  );
}

function ProfileCard({ me, reload }: { me: PortalPerson; reload: () => void }) {
  const { show } = useToast();
  const [f, setF] = useState({ name: me.name, age: me.age != null ? String(me.age) : "", gender: me.gender ?? "" });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await send("/api/patient/profile", "PATCH", f);
      show({ status: "success", title: "Profile saved" });
      reload();
    } catch (e) {
      show({ status: "error", title: "Not saved", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Your details" description={`Signed in with ${me.phone}. Clinics keep their own copy of your details.`} footer={<div className="flex justify-end"><Button onClick={save} loading={busy}>Save</Button></div>}>
      <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <TextInput label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <TextInput label="Age" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} inputMode="numeric" />
        <Select label="Sex" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} placeholder="Choose" options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }]} />
      </div>
    </Card>
  );
}

function EmailCard() {
  const { show } = useToast();
  const [state, setState] = useState<{ email: string | null; pending: string | null } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/auth/email")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setState({ email: j.email ?? null, pending: j.pending ?? null }));
  }, []);
  async function save() {
    setBusy(true);
    try {
      const j = await send("/api/auth/email", "POST", { email, password });
      setState((s) => ({ email: s?.email ?? null, pending: j.pending ?? email }));
      setEmail("");
      setPassword("");
      show({ status: "success", title: "Check your inbox", description: "Click the link we sent to confirm the email." });
    } catch (e) {
      show({ status: "error", title: "Not saved", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card
      title="Email"
      description={state?.email ? `Your email is ${state.email}. Password reset codes go here.` : "Add an email so you can reset your password yourself."}
      footer={<div className="flex justify-end"><Button onClick={save} loading={busy} disabled={!email.trim() || !password}>{state?.email ? "Change email" : "Add email"}</Button></div>}
    >
      {state?.pending && <Alert className="mt-4" status="information" title={`Waiting for ${state.pending}`} description="Open the link in that inbox to finish." />}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <TextInput label="New email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <PasswordInput label="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </div>
    </Card>
  );
}

function PasswordCard() {
  const { show } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await send("/api/auth/password", "POST", { current, password: next });
      setCurrent("");
      setNext("");
      show({ status: "success", title: "Password changed" });
    } catch (e) {
      show({ status: "error", title: "Not changed", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Password" description="Forgot it? Use “Forgot password?” on the sign-in page." footer={<div className="flex justify-end"><Button onClick={save} loading={busy} disabled={!current || next.length < 8}>Change password</Button></div>}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <PasswordInput label="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        <PasswordInput label="New password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" hint="At least 8 characters." />
      </div>
    </Card>
  );
}
