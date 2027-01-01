// Shapes shared by the doctor workspace screens and its API routes.

export type Gender = "male" | "female" | "other";

export type Patient = {
  id: string;
  patient_code: string | null;
  name: string;
  phone: string;
  age: number | null;
  gender: Gender | null;
  allergies?: string | null;
  blood_group?: string | null;
  /** What the patient wrote in their own account; the clinic can't change it. */
  told?: { allergies: string | null; conditions: string | null; no_conditions: boolean } | null;
  /** Printed on prescriptions so the patient can add this record online. */
  portal_code?: string | null;
};

export type VisitStatus = "scheduled" | "checked-in" | "in-consultation" | "checked-out" | "cancelled" | "no-show" | "left-early";

export type Visit = {
  id: string;
  date: string;
  time_slot: string;
  serial_number: number | null;
  status: VisitStatus;
  service: string;
  visit_type: string;
  fee: number | null;
  problem_text: string | null;
  notes: string | null;
  created_at: string;
  checked_in_at?: string | null;
  completed_at?: string | null;
  session?: number;
  emergency?: boolean;
  called_at?: string | null;
  paid_amount?: number | null;
  paid_method?: string | null;
  cancel_reason?: string | null;
  cancelled_by?: string | null;
  needs_new_day?: boolean;
  walk_in?: boolean;
  /** A video visit with its own link. */
  video?: boolean;
  patient: Patient | null;
  has_rx?: boolean;
};

export type Medicine = {
  name: string;
  dosage: string;     // strength, e.g. "500 mg"
  frequency: string;  // e.g. "1+0+1"
  duration: string;   // e.g. "7 days"
  instructions: string; // e.g. "After food"
};

export type Vitals = { bp?: string; pulse?: string; temp?: string; weight?: string; spo2?: string };

export type Prescription = {
  id: string;
  appointment_id: string;
  patient_id: string | null;
  complaints: string | null;
  diagnosis: string | null;
  investigations: string | null;
  advice: string | null;
  medicines: Medicine[];
  notes: string | null;
  fee: number | null;
  next_appointment_date: string | null;
  vitals: Vitals | null;
  created_at: string;
  /** Changed after it was first saved; the earlier version is kept. */
  edited_at?: string | null;
  updated_at?: string | null;
  /** For the doctor only: never printed or shown to the patient. */
  private_remarks?: string | null;
};

/** A prescription the doctor saved to use again. */
export type RxSet = { id: string; name: string; medicines: Medicine[]; investigations: string | null; advice: string | null };

export type PatientHistory = {
  patient: Patient;
  visits: Visit[];
  prescriptions: Prescription[];
};

export const STATUS_LABEL: Record<VisitStatus, string> = {
  scheduled: "Booked",
  "checked-in": "Waiting",
  "in-consultation": "In room",
  "checked-out": "Done",
  cancelled: "Cancelled",
  "no-show": "No-show",
  "left-early": "Left early",
};

/** Old prescriptions stored medicines under `medications` or as loose objects. */
export function normaliseMedicines(raw: unknown): Medicine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : typeof o[k] === "number" ? String(o[k]) : "");
      return { name: s("name"), dosage: s("dosage") || s("dose"), frequency: s("frequency"), duration: s("duration"), instructions: s("instructions") };
    })
    .filter((m) => m.name.trim());
}
