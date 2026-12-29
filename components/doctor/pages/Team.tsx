"use client";
// Assistant: invite someone to run the front desk (check-in, payments,
// walk-ins), send them a fresh link, or stop their access.
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, MessageCircle, UserPlus } from "lucide-react";
import { Badge, Banner, Button, Card, Modal, TextInput, useToast } from "@/components/ds";
import { useDoctor } from "../DoctorContext";

type Staff = { id: string; name: string; phone: string; status: "invited" | "active"; token_expires: string | null; created_at: string; joined_at: string | null; last_seen_at: string | null };

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 10) return "active now";
  if (m < 60) return `seen ${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `seen ${h} h ago`;
  return `seen ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso))}`;
};

export function Team() {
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
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't save. Try again." }); return; }
    setLink({ name: j.staff.name, phone: j.staff.phone, url: j.link });
    setName(""); setPhone("");
    load();
  }

  async function relink(s: Staff) {
    setBusy(s.id);
    const r = await fetch("/api/doctor/team", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id }) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't make a new link." }); return; }
    setLink({ name: s.name, phone: s.phone, url: j.link });
    load();
  }

  async function remove(s: Staff) {
    setBusy(s.id);
    const r = await fetch(`/api/doctor/team?id=${s.id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    setRemoving(null);
    if (!r.ok) { show({ status: "error", title: j.error || "Couldn't remove. Try again." }); return; }
    show({ status: "success", title: `${s.name} can't open your desk any more` });
    load();
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div>
        <h1 className="text-h3 font-semibold text-text-primary">Assistant</h1>
        <p className="mt-1 text-body-2 text-text-secondary">
          Someone at your chamber can check patients in, take fees and add walk-ins on their own phone. They never see prescriptions, notes or history.
        </p>
      </div>

      {!full && <Banner status="information" title="Assistants open after the database update" description="Everything else keeps working meanwhile." />}

      <Card title="People who run your desk">
        <div className="mt-4">
          {staff === null ? (
            <div className="h-20 animate-pulse rounded-12 bg-background-tertiary" />
          ) : staff.length === 0 ? (
            <p className="text-body-2 text-text-secondary">No one yet. Invite your assistant below; they get a link to open on their phone.</p>
          ) : (
            <ul className="divide-y divide-border-tertiary">
              {staff.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-label-2 font-semibold text-text-primary">
                      {s.name}
                      {s.status === "active" ? <Badge color="green" size="sm">Joined</Badge> : <Badge color="orange" size="sm">Link sent</Badge>}
                    </p>
                    <p className="text-body-3 text-text-secondary">
                      {s.phone}
                      {s.status === "active" && s.last_seen_at ? ` · ${ago(s.last_seen_at)}` : ""}
                      {s.status === "invited" && s.token_expires ? ` · link works until ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(s.token_expires))}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" loading={busy === s.id} onClick={() => relink(s)}>New link</Button>
                    <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => setRemoving(s)}>Remove</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card title="Invite an assistant" description="Use the number they'll sign in with.">
        <form className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); invite(); }}>
          <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Rahim" maxLength={60} />
          <TextInput label="Mobile number" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          <Button htmlType="submit" leftIcon={<UserPlus size={18} aria-hidden />} loading={saving} disabled={!full || !name.trim() || !phone.trim()}>Invite</Button>
        </form>
      </Card>

      {link && <LinkModal {...link} doctor={doctor.name} onClose={() => setLink(null)} />}

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        type="destructive"
        title={`Remove ${removing?.name ?? ""}?`}
        description="They're signed out of your desk straight away. You can invite them again later."
        footer={<>
          <Button variant="secondary" onClick={() => setRemoving(null)}>Back</Button>
          <Button variant="destructive" loading={busy === removing?.id} onClick={() => removing && remove(removing)}>Remove</Button>
        </>}
      />
    </div>
  );
}

function LinkModal({ name, phone, url, doctor, onClose }: { name: string; phone: string; url: string; doctor: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `${name}, this is your link to run ${doctor}'s desk on BookMyDoc. Open it on your phone: ${url}`;
  const wa = `https://wa.me/88${phone.replace(/^88/, "")}?text=${encodeURIComponent(text)}`;
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link stays on screen to copy by hand */ }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Send ${name} this link`}
      description="It works once, for 7 days. We only show it now, so send it before you close this."
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="flex flex-col gap-3 pb-2">
        <p className="break-all rounded-12 bg-background-secondary px-4 py-3 font-mono text-body-3 text-text-primary">{url}</p>
        <div className="flex flex-wrap gap-2">
          <a href={wa} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary"><MessageCircle size={16} aria-hidden /> Send on WhatsApp</a>
          <Button size="sm" variant="secondary" leftIcon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} onClick={copy}>{copied ? "Copied" : "Copy link"}</Button>
        </div>
      </div>
    </Modal>
  );
}
