// The line between the two browsers. No React here: the screens start it,
// give it the camera, and hear back through `on`.
import type { DoctorPoll, PatientPoll, Sdp } from "./types";

export type Line = "off" | "connecting" | "on" | "lost";
type Poll = Partial<PatientPoll> & Partial<DoctorPoll> & { error?: string };

const GATHER_MS = 2500; // how long to look for ways to connect before sending the offer
const ANSWER_MS = 15_000; // no answer by then: try again
const DROP_MS = 6000; // a short drop usually mends itself

type On = { info: (p: Poll) => void; line: (l: Line) => void; remote: (s: MediaStream | null) => void; offline: (yes: boolean) => void };

export class VideoCall {
  readonly peer = crypto.randomUUID();
  private pc: RTCPeerConnection | null = null;
  private ice: RTCIceServer[] | null = null;
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dropTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private line: Line = "off";
  private wasOn = false;
  private offerId = "";
  private offeredAt = 0;
  private answered = false;
  private other = "";
  private broken = false;
  private misses = 0;

  constructor(private role: "doctor" | "patient", private url: string, private on: On) {}

  /** `first` is "join" for the patient, "poll" or "take" for the doctor. */
  start(stream: MediaStream | null, first: string) {
    this.stream = stream;
    void this.tick(first);
  }

  /** Camera changed (turned on later, or another device). */
  async setStream(stream: MediaStream | null) {
    this.stream = stream;
    if (!this.pc) return;
    for (const kind of ["audio", "video"] as const) {
      const track = stream?.getTracks().find((t) => t.kind === kind) ?? null;
      const tr = this.pc.getTransceivers().find((x) => x.receiver.track.kind === kind);
      if (tr) await tr.sender.replaceTrack(track).catch(() => {});
    }
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.close();
    const body = JSON.stringify({ peer: this.peer, action: "leave" });
    // Also gets through while the page is closing.
    fetch(this.url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }

  private async post(body: Record<string, unknown>): Promise<Poll | null> {
    try {
      const r = await fetch(this.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ peer: this.peer, ...(this.ice ? {} : { ice: true }), ...body }), signal: AbortSignal.timeout(12_000) });
      if (r.status >= 500) throw new Error();
      const j = (await r.json()) as Poll;
      if (j.ice) this.ice = j.ice;
      this.misses = 0;
      this.on.offline(false);
      return j;
    } catch {
      if (++this.misses >= 2) this.on.offline(true);
      return null;
    }
  }

  private async tick(action = "poll") {
    if (this.stopped) return;
    const j = await this.post({ action });
    if (this.stopped) return;
    if (j) {
      this.on.info(j);
      try {
        if (this.role === "doctor") await this.doctorStep(j);
        else await this.patientStep(j);
      } catch {
        this.broken = true;
      }
    }
    if (this.stopped || j?.replaced || j?.busy || j?.state === "done" || j?.state === "gone") {
      if (!this.stopped) this.close();
      return;
    }
    const live = this.role === "doctor" || j?.state === "live";
    this.timer = setTimeout(() => void this.tick(), !j ? 3000 : this.line === "on" ? 4500 : live ? 1500 : 4000);
  }

  private async doctorStep(j: Poll) {
    if (j.mode === "phone") return this.close();
    const late = this.offerId && !this.answered && Date.now() - this.offeredAt > ANSWER_MS;
    if (j.patient && (!this.pc || j.patient !== this.other || this.broken || late)) {
      const pc = this.open();
      this.other = j.patient;
      for (const kind of ["audio", "video"] as const) {
        const track = this.stream?.getTracks().find((t) => t.kind === kind);
        if (track) pc.addTrack(track, this.stream!);
        else pc.addTransceiver(kind, { direction: "sendrecv" });
      }
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (this.pc !== pc || this.stopped) return;
      this.offerId = crypto.randomUUID();
      this.offeredAt = Date.now();
      await this.post({ action: "offer", to: j.patient, offer: { id: this.offerId, type: "offer", sdp: pc.localDescription!.sdp } });
      return;
    }
    if (j.answer && this.pc && !this.answered && j.answer.id === this.offerId) {
      this.answered = true;
      await this.pc.setRemoteDescription({ type: "answer", sdp: j.answer.sdp });
    }
    if (!j.patient && this.pc && this.line !== "on") this.close();
  }

  private async patientStep(j: Poll) {
    if (j.mode === "phone" || j.state !== "live") return this.close();
    const o: Sdp | null | undefined = j.offer;
    if (!o || o.id === this.offerId) return;
    this.offerId = o.id;
    const pc = this.open();
    await pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
    for (const tr of pc.getTransceivers()) {
      const track = this.stream?.getTracks().find((t) => t.kind === tr.receiver.track.kind) ?? null;
      tr.direction = "sendrecv";
      await tr.sender.replaceTrack(track);
    }
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (this.pc !== pc || this.stopped) return;
    await this.post({ action: "answer", answer: { id: o.id, type: "answer", sdp: pc.localDescription!.sdp } });
  }

  private open() {
    this.close(true);
    const pc = new RTCPeerConnection({ iceServers: this.ice ?? [] });
    this.pc = pc;
    this.broken = false;
    this.answered = false;
    const remote = new MediaStream();
    pc.ontrack = (e) => {
      remote.addTrack(e.track);
      this.on.remote(remote);
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState;
      if (s === "connected") {
        if (this.dropTimer) clearTimeout(this.dropTimer);
        this.dropTimer = null;
        this.wasOn = true;
        this.setLine("on");
      } else if (s === "failed") this.drop();
      else if (s === "disconnected") {
        this.setLine("lost");
        this.dropTimer ??= setTimeout(() => { if (this.pc === pc) this.drop(); }, DROP_MS);
      }
    };
    this.setLine(this.wasOn ? "lost" : "connecting");
    return pc;
  }

  /** The line is gone: the doctor's side offers again at the next step. */
  private drop() {
    this.broken = true;
    this.setLine("lost");
  }

  private close(reopening = false) {
    if (this.dropTimer) clearTimeout(this.dropTimer);
    this.dropTimer = null;
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
      this.on.remote(null);
    }
    if (reopening) return;
    this.other = "";
    this.wasOn = false;
    this.setLine("off");
  }

  private setLine(l: Line) {
    if (l === this.line) return;
    this.line = l;
    this.on.line(l);
  }
}

function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((done) => {
    const end = () => { clearTimeout(timer); done(); };
    const timer = setTimeout(end, GATHER_MS);
    pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && end());
  });
}
