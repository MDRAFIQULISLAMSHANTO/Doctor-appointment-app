// Working without internet, for the front desk and the doctor (Figma section
// 11). Lists are kept on the device as they load; changes are sent at once when
// there is internet, or saved here and sent in order when it is back.
"use client";
import { useSyncExternalStore } from "react";
import * as disk from "./db";
import type { Change, ChangeKind, ChangeLabel, Notices, Result } from "./types";

export type Saved = Change & { owner: string; seq: number; base?: unknown };
/** A change the server said no to: shown until someone deals with it. */
export type Problem = { change: Saved; error: string };
export type SerialChange = { name: string; from: number; to: number };

export type OfflineState = {
  online: boolean;
  phase: "idle" | "syncing" | "failed" | "done";
  queue: Saved[];
  problems: Problem[];
  serials: SerialChange[];
  /** How many went out in the last sync. */
  sent: number;
  notices: Notices;
  /** When the list on screen was last fresh, if it isn't now. */
  listAt: string | null;
  /** The doctor removed this assistant; this many changes went to the doctor to check. */
  ended: number | null;
};

const EMPTY: Notices = { conflicts: [], held: [], offline: [] };
const START: OfflineState = { online: true, phase: "idle", queue: [], problems: [], serials: [], sent: 0, notices: EMPTY, listAt: null, ended: null };
const WAIT_MS = 12_000;
const SYNC_WAIT_MS = 55_000;
const BEAT_MS = 30_000;
const KEEP_LISTS_MS = 36 * 3_600_000;
const BATCH = 10;
/** Also in public/sw.js. */
const PICTURES = ["/logo.svg", "/landing/logo-mark.svg", "/landing/nav-language.svg"];
/** Fired when saved work has reached the server, so lists load again. */
export const SYNCED = "bookmydoc:synced";

let state = START;
let owner = "";
let seq = 0;
let syncing = false;
let doneTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (p: Partial<OfflineState>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useOffline = () => useSyncExternalStore(subscribe, () => state, () => START);
export const peek = () => state;

let tabs: BroadcastChannel | null = null;
const tell = () => tabs?.postMessage("changed");
const newRef = () => crypto.randomUUID();
const mine = <T extends { owner: string }>(list: T[]) => list.filter((c) => c.owner === owner);

async function readQueue() {
  const queue = mine(await disk.all<Saved>("queue")).sort((a, b) => a.seq - b.seq);
  const kept = (await disk.get<{ problems: Problem[]; serials: SerialChange[] }>("kv", `notes:${owner}`)) ?? { problems: [], serials: [] };
  set({ queue, ...kept });
}
const keepNotes = () => disk.put("kv", `notes:${owner}`, { problems: state.problems, serials: state.serials }).then(tell);

// ── Who and where ───────────────────────────────────────────────────────────

function device() {
  try {
    const saved = localStorage.getItem("bmd-device");
    if (saved) return saved;
    const made = newRef();
    localStorage.setItem("bmd-device", made);
    return made;
  } catch {
    return "";
  }
}

/** Keep the page and the files it needs, so it opens without internet. */
async function keepPage() {
  if (!("caches" in window) || !navigator.serviceWorker?.controller) return;
  try {
    const [pages, files] = [await caches.open("bmd-pages"), await caches.open("bmd-files")];
    const here = location.pathname === "/desk" ? "/desk" : "/doctor";
    const page = await fetch(here, { credentials: "same-origin", headers: { accept: "text/html" } });
    if (page.ok && !page.redirected) await pages.put(here, page);
    await files.addAll(PICTURES).catch(() => {});
    const urls = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => u.startsWith(`${location.origin}/_next/static/`) || u.startsWith(`${location.origin}/fonts/`));
    for (const u of new Set(urls)) if (!(await files.match(u))) await files.add(u).catch(() => {});
  } catch {
    // No room, or not allowed: online work is unaffected.
  }
}

/** Starts for the signed-in person; returns how to stop. */
export function start(who: string) {
  owner = who;
  tabs = "BroadcastChannel" in window ? new BroadcastChannel("bookmydoc") : null;
  if (tabs) tabs.onmessage = () => void readQueue();
  let live = true;
  void (async () => {
    // Lists belong to whoever was signed in when they loaded.
    const before = await disk.get<string>("kv", "owner");
    if (before !== who) {
      if (before) dropDrafts();
      for (const k of await disk.keys("kv")) if (k.startsWith("list:")) await disk.drop("kv", k);
      await disk.put("kv", "owner", who);
    }
    for (const k of await disk.keys("kv")) {
      if (!k.startsWith("list:")) continue;
      const kept = await disk.get<Kept>("kv", k);
      if (!kept || Date.now() - new Date(kept.at).getTime() > KEEP_LISTS_MS) await disk.drop("kv", k);
    }
    if (!live) return;
    await readQueue();
    void beat();
    void navigator.serviceWorker?.ready.then(() => setTimeout(() => live && void keepPage(), 4000));
  })();

  const again = () => void beat();
  const gone = () => lost();
  const seen = () => { if (document.visibilityState === "visible") void beat(); else away(); };
  const timer = setInterval(() => { if (document.visibilityState === "visible" || state.queue.length) void beat(); }, BEAT_MS);
  window.addEventListener("online", again);
  window.addEventListener("offline", gone);
  window.addEventListener("pagehide", away);
  document.addEventListener("visibilitychange", seen);
  return () => {
    live = false;
    clearInterval(timer);
    window.removeEventListener("online", again);
    window.removeEventListener("offline", gone);
    window.removeEventListener("pagehide", away);
    document.removeEventListener("visibilitychange", seen);
    tabs?.close();
    tabs = null;
  };
}

function away() {
  if (!owner || !state.online) return;
  navigator.sendBeacon?.("/api/sync", new Blob([JSON.stringify({ device: device(), away: true })], { type: "application/json" }));
}

const lost = () => { if (state.online) set({ online: false, phase: state.phase === "done" ? "idle" : state.phase }); };
const found = () => {
  const was = state.online;
  if (!was) set({ online: true });
  if (state.queue.length) void sync();
  else if (!was) window.dispatchEvent(new Event(SYNCED));
};

async function call(url: string, init: RequestInit = {}, wait = WAIT_MS) {
  return fetch(url, { cache: "no-store", ...init, signal: AbortSignal.timeout(wait) });
}
const post = (body: unknown, wait?: number) => call("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, wait);

/** Says this screen is open, and asks what needs a look. Also how a lost connection is noticed to be back. */
export async function beat(): Promise<boolean> {
  if (!owner) return false;
  try {
    const r = await call(`/api/sync?device=${device()}`);
    if (r.ok) set({ notices: await r.json() });
    // Signed out or removed: saved work still goes through sync(), which finds out which.
    if (r.status < 500) found();
    return true;
  } catch {
    lost();
    return false;
  }
}

// ── Reading ─────────────────────────────────────────────────────────────────

type Kept = { at: string; data: unknown };
export class HttpError extends Error { constructor(public status: number, message = "") { super(message); } }

/** Load a list, or the copy on this device when there is no internet. `main` is the list whose time the banner shows. */
export async function load<T>(url: string, o: { main?: boolean } = {}): Promise<T> {
  const key = `list:${url}`;
  let r: Response;
  try {
    r = await call(url);
  } catch {
    lost();
    const kept = await disk.get<Kept>("kv", key);
    if (!kept) throw new HttpError(0);
    if (o.main) set({ listAt: kept.at });
    return kept.data as T;
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(r.status, typeof data?.error === "string" ? data.error : "");
  if (o.main) set({ listAt: new Date().toISOString() });
  if (!state.online) found();
  void disk.put("kv", key, { at: new Date().toISOString(), data } satisfies Kept);
  return data as T;
}
/** How old the copy on this device is, in ms. */
export async function ageOf(url: string) {
  const kept = await disk.get<Kept>("kv", `list:${url}`);
  return kept ? Date.now() - new Date(kept.at).getTime() : Infinity;
}

// ── Changing ────────────────────────────────────────────────────────────────

type Person = { id: string; name: string; serial: number | null; session: number; today: boolean };
let people = new Map<string, Person>();
let sessionNow = 1;
/** The list on screen, so saved changes can say who they are about and guess the next serial. */
export function remember(list: Person[], session?: number) {
  people = new Map(list.map((p) => [p.id, p]));
  if (session) sessionNow = session;
}
function guessSerial() {
  const used = [...people.values()].filter((p) => p.today && p.session === sessionNow).map((p) => p.serial ?? 0);
  const waiting = state.queue.filter((c) => c.body.action === "walk-in" && c.label.session === sessionNow).map((c) => c.label.serial ?? 0);
  return Math.max(0, ...used, ...waiting) + 1;
}

export type Reply = { ok: boolean; status: number; json: Record<string, unknown> };

/** Send one change now, or save it on this device. Answers at once either way. */
export async function change(kind: ChangeKind, body: Record<string, unknown>, label?: ChangeLabel): Promise<Reply> {
  const about = people.get(String(body.id ?? body.appointment_id ?? ""));
  const c: Change = { ref: newRef(), kind, at: new Date().toISOString(), late: false, body, label: label ?? { name: about?.name ?? String(body.name ?? ""), serial: about?.serial ?? null } };
  if (!owner) return { ok: false, status: 0, json: {} };
  if (state.online && !state.queue.length) {
    try {
      const r = await post({ owner, changes: [c] });
      const j = await r.json().catch(() => ({}));
      const one = (j.results as Result[] | undefined)?.[0];
      if (r.status === 401 && j.signedOut) { location.href = `/login?next=${encodeURIComponent(location.pathname)}`; return { ok: false, status: 401, json: {} }; }
      if (!r.ok || !one) return { ok: false, status: r.status, json: { error: j.error } };
      return { ok: one.ok, status: one.status, json: one };
    } catch {
      lost();
    }
  }
  const saved: Saved = { ...c, late: true, owner, seq: Date.now() * 100 + (seq++ % 100) };
  const walkIn = body.action === "walk-in";
  if (walkIn) saved.label = { ...saved.label, session: sessionNow, serial: guessSerial() };
  // Writing the same prescription again replaces the one still waiting.
  const before = kind === "rx" ? state.queue.find((q) => q.kind === "rx" && q.body.appointment_id === body.appointment_id) : undefined;
  if (before) saved.body = { ...body, base: before.body.base, prev: before.ref };
  const safe = await disk.put("queue", saved.ref, saved);
  if (before) await disk.drop("queue", before.ref);
  set({ queue: [...state.queue.filter((q) => q.ref !== before?.ref), saved], phase: state.phase === "done" ? "idle" : state.phase });
  tell();
  if (state.online) void sync();
  return { ok: true, status: 202, json: { queued: true, safe, ref: saved.ref, id: walkIn || body.action === "book" ? `local:${saved.ref}` : body.id, name: saved.label.name, serial: walkIn ? saved.label.serial : undefined } };
}

/** Send everything saved here, in order. */
export async function sync(): Promise<void> {
  if (syncing || !owner) return;
  syncing = true;
  try {
    const work = () => sendAll();
    // One tab at a time; the others read the result.
    if (navigator.locks) await navigator.locks.request("bookmydoc-sync", { ifAvailable: true }, async (lock) => { if (lock) await work(); });
    else await work();
  } finally {
    syncing = false;
  }
}

async function sendAll() {
  await readQueue();
  if (!state.queue.length) return;
  clearTimeout(doneTimer);
  set({ phase: "syncing", sent: 0 });
  let sent = 0;
  const problems = [...state.problems];
  const serials = [...state.serials];
  let failed = false;
  while (state.queue.length && !failed) {
    const batch = state.queue.slice(0, BATCH);
    let j: { results?: Result[]; ended?: boolean; signedOut?: boolean };
    try {
      const r = await post({ owner, changes: batch.map((c): Change => ({ ref: c.ref, kind: c.kind, at: c.at, late: true, body: c.body, label: c.label })) }, SYNC_WAIT_MS);
      j = await r.json().catch(() => ({}));
      if (!r.ok && !j.results) {
        if (j.ended) { set({ ended: 0 }); await wipe(); return; }
        failed = true;
        break;
      }
    } catch {
      lost();
      failed = true;
      break;
    }
    const done = new Set<string>();
    for (const r of j.results ?? []) {
      const c = batch.find((x) => x.ref === r.ref);
      if (!c) continue;
      if (!r.ok && (r.status >= 500 || r.status === 425)) { failed = true; break; }
      done.add(c.ref);
      if (!r.ok) { problems.push({ change: c, error: r.error ?? "" }); continue; }
      sent++;
      if (c.body.action === "walk-in" && r.serial && c.label.serial && r.serial !== c.label.serial) serials.push({ name: c.label.name, from: c.label.serial, to: r.serial });
    }
    if (!done.size) failed = true;
    // Notes first: if the page closes here, a change is sent again (harmless) rather than lost.
    if (!j.ended) { set({ problems: [...problems], serials: [...serials] }); await keepNotes(); }
    for (const ref of done) await disk.drop("queue", ref);
    // Anything saved meanwhile stays in line.
    set({ queue: state.queue.filter((c) => !done.has(c.ref)) });
    if (j.ended && !state.queue.length) { set({ ended: sent }); await wipe(); return; }
  }
  tell();
  set({ phase: failed ? "failed" : "done", sent });
  if (sent || !failed) window.dispatchEvent(new Event(SYNCED));
  if (!failed) doneTimer = setTimeout(() => set({ phase: "idle" }), 8000);
}

/** "Try again" / "Try now". */
export async function tryNow() {
  if (await beat()) await sync();
}

// ── Dealing with what came back ─────────────────────────────────────────────

export async function removeProblem(ref: string) {
  set({ problems: state.problems.filter((p) => p.change.ref !== ref) });
  await keepNotes();
}
export async function seenSerials() {
  set({ serials: [] });
  await keepNotes();
}
/** Take back something saved here that hasn't been sent (a booking request). */
export async function takeBack(ref: string) {
  if (state.phase === "syncing") return;
  await disk.drop("queue", ref);
  set({ queue: state.queue.filter((c) => c.ref !== ref) });
  tell();
}
export async function decide(body: Record<string, unknown>): Promise<Reply> {
  try {
    const r = await post(body, SYNC_WAIT_MS);
    const json = await r.json().catch(() => ({}));
    void beat();
    window.dispatchEvent(new Event(SYNCED));
    return { ok: r.ok, status: r.status, json };
  } catch {
    lost();
    return { ok: false, status: 0, json: {} };
  }
}

/** The session ended: lists go, work that wasn't sent stays for the next sign-in. */
export async function forgetLists() {
  for (const k of await disk.keys("kv")) if (k.startsWith("list:")) await disk.drop("kv", k);
}

/** Prescriptions being written and not saved (see Consultation). */
export function drafts() {
  try { return Object.keys(localStorage).filter((k) => k.startsWith("rx:")); } catch { return []; }
}
const dropDrafts = () => drafts().forEach((k) => localStorage.removeItem(k));

/** At sign-out: nothing about patients stays on the device. */
export async function wipe() {
  dropDrafts();
  for (const c of mine(await disk.all<Saved>("queue"))) await disk.drop("queue", c.ref);
  await disk.clear("kv");
  try {
    for (const k of await caches.keys()) if (k.startsWith("bmd-")) await caches.delete(k);
  } catch { /* nothing kept */ }
  set({ queue: [], problems: [], serials: [], notices: EMPTY, listAt: null, phase: "idle" });
  tell();
}
