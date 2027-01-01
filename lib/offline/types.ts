// What a device keeps and sends when the internet drops (Figma section 11).

/** Desk changes that can wait for the internet. Moving, cancelling, closing a session and changing a fee can't. */
export const CAN_WAIT = [
  "check-in", "undo-check-in", "no-show", "undo-no-show", "call", "uncall", "back-to-waiting", "emergency", "not-emergency",
  "left-early", "undo-left-early", "paid", "walk-in", "book",
] as const;

export type ChangeKind = "desk" | "visit" | "rx";
/** For the list on the device and for the doctor checking it: who it is about. */
export type ChangeLabel = { name: string; serial?: number | null; session?: number };
export type Change = { ref: string; kind: ChangeKind; at: string; late: boolean; body: Record<string, unknown>; label: ChangeLabel };

export type Result = { ref: string; ok: boolean; status: number; error?: string; id?: string; serial?: number | null; conflict?: boolean; [k: string]: unknown };

export type Payment = { amount: number | null; method: string | null; by: string | null; at: string | null };
export type Conflict = {
  id: string; kind: "payment" | "prescription"; visit: string; name: string; serial: number | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  first: any; second: any;
};
export type Held = { id: string; staff: string; change: Change; /** When it reached us; the change's own time is only what the device says. */ got: string; /** False when we can't tell who it is about: it can't be added. */ known: boolean; /** What a new visit would be for. */ service: string | null };
export type Notices = { conflicts: Conflict[]; held: Held[]; offline: { name: string; since: string; doctor: boolean }[] };
