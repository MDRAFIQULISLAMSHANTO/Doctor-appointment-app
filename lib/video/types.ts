// What the two video screens and their API routes say to each other.
export type Sdp = { id: string; type: "offer" | "answer"; sdp: string };

/** early: another day. waiting: today, not started. live: the doctor started. */
export type PatientState = "early" | "waiting" | "live" | "done" | "gone";

export type PatientPoll = {
  state: PatientState;
  mode: "video" | "phone";
  waiting: number;
  offer: Sdp | null;
  /** The same link was opened somewhere else, which has the call now. */
  replaced?: boolean;
  rx?: boolean;
  ice?: RTCIceServer[];
};

export type DoctorPoll = {
  mode: "video" | "phone";
  /** The patient's browser, when it is on the page now. */
  patient: string | null;
  answer: Sdp | null;
  /** The doctor has this video open on another screen. */
  busy?: boolean;
  ice?: RTCIceServer[];
};
