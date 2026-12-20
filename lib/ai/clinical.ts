// Builds what the AI is told about the patient, from an allow-list of clinical
// fields only. Names, phone numbers, Patient IDs and addresses are never read
// from the request, so they can't be sent to a provider.
import "server-only";
import type { AiSuggestions } from "./models";

const str = (v: unknown, max = 600) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);

export function clinicalContext(raw: unknown): string {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const lines: string[] = [];

  const age = typeof c.age === "number" && c.age > 0 && c.age < 130 ? `${Math.round(c.age)} years` : "age not recorded";
  const sex = ["male", "female", "other"].includes(String(c.gender)) ? String(c.gender) : "sex not recorded";
  lines.push(`Patient: ${age}, ${sex}.`);
  lines.push(`Allergies: ${str(c.allergies, 200) || "none recorded"}.`);

  const v = (c.vitals && typeof c.vitals === "object" ? c.vitals : {}) as Record<string, unknown>;
  const vitals = [
    str(v.bp, 12) && `BP ${str(v.bp, 12)} mmHg`,
    str(v.pulse, 12) && `pulse ${str(v.pulse, 12)}/min`,
    str(v.temp, 12) && `temp ${str(v.temp, 12)} °F`,
    str(v.weight, 12) && `weight ${str(v.weight, 12)} kg`,
    str(v.spo2, 12) && `SpO2 ${str(v.spo2, 12)}%`,
  ].filter(Boolean);
  if (vitals.length) lines.push(`Vitals: ${vitals.join(", ")}.`);

  if (str(c.complaints)) lines.push(`Complaints: ${str(c.complaints)}`);
  if (str(c.diagnosis)) lines.push(`Doctor's working diagnosis: ${str(c.diagnosis)}`);

  const meds = list(c.medicines, 15)
    .map((m) => {
      const r = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
      return [str(r.name, 80), str(r.dosage, 30), str(r.frequency, 30), str(r.duration, 30)].filter(Boolean).join(" ");
    })
    .filter(Boolean);
  if (meds.length) lines.push(`Already prescribed today: ${meds.join("; ")}.`);
  if (str(c.investigations)) lines.push(`Tests already chosen: ${str(c.investigations, 300)}`);
  if (str(c.advice)) lines.push(`Advice already written: ${str(c.advice, 300)}`);

  const past = list(c.past, 3)
    .map((p) => {
      const r = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      const names = list(r.medicines, 10).map((n) => str(n, 60)).filter(Boolean).join(", ");
      const d = str(r.date, 10);
      const dx = str(r.diagnosis, 160);
      return d && (dx || names) ? `${d}: ${dx || "no diagnosis noted"}${names ? ` (medicines: ${names})` : ""}` : "";
    })
    .filter(Boolean);
  if (past.length) lines.push(`Earlier visits with this doctor: ${past.join(" | ")}`);

  return lines.join("\n");
}

export const hasClinicalText = (raw: unknown) => {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return !!(str(c.complaints) || str(c.diagnosis));
};

const closed = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const strings = { type: "array", items: { type: "string" } };

export const SUGGESTION_SCHEMA = closed({
  diagnoses: { type: "array", items: closed({ name: { type: "string" }, why: { type: "string" } }) },
  investigations: strings,
  medicines: {
    type: "array",
    items: closed({
      name: { type: "string" },
      strength: { type: "string" },
      dose: { type: "string" },
      duration: { type: "string" },
      instructions: { type: "string" },
      why: { type: "string" },
    }),
  },
  advice: strings,
  warnings: strings,
});

export function suggestionPrompt(specialty: string) {
  return [
    `You help a registered doctor in Bangladesh (${specialty || "general practice"}) while they write a prescription. The doctor makes every decision; you offer options they can add with one click.`,
    "Base suggestions on the complaints, vitals, age, sex, allergies and anything already prescribed. Never suggest a medicine the patient is allergic to or one that duplicates or interacts badly with what is already prescribed; put such concerns in warnings.",
    "Medicines: write the name the way Bangladeshi prescriptions do, with the form first and the generic name (e.g. \"Tab. Paracetamol\", \"Cap. Omeprazole\", \"Syp. Cetirizine\"). strength like \"500 mg\"; dose in the 1+0+1 morning+noon+night format (or \"When needed\"); duration like \"7 days\"; instructions like \"After food\". Prefer first-line, widely available options. Give at most 5 medicines.",
    "Diagnoses: at most 4 likely or differential diagnoses, most likely first, each with a one-line reason. Investigations: at most 6, only those that would change management. Advice: at most 5 short patient-friendly lines.",
    "Warnings: red flags that need urgent referral, missing information that matters, or safety concerns. Leave arrays empty rather than guessing. Keep every reason under 20 words.",
  ].join("\n");
}

const s = (v: unknown, max = 160) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const strs = (v: unknown, n: number, max = 160) => list(v, n).map((x) => s(x, max)).filter(Boolean);

export function toSuggestions(o: Record<string, unknown>): AiSuggestions {
  return {
    diagnoses: list(o.diagnoses, 4)
      .map((d) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {}))
      .map((d) => ({ name: s(d.name, 120), why: s(d.why) }))
      .filter((d) => d.name),
    investigations: strs(o.investigations, 6, 80),
    medicines: list(o.medicines, 5)
      .map((m) => (m && typeof m === "object" ? (m as Record<string, unknown>) : {}))
      .map((m) => ({
        name: s(m.name, 80),
        strength: s(m.strength, 30),
        dose: s(m.dose, 30),
        duration: s(m.duration, 30),
        instructions: s(m.instructions, 60),
        why: s(m.why),
      }))
      .filter((m) => m.name),
    advice: strs(o.advice, 5),
    warnings: strs(o.warnings, 5, 240),
  };
}

export function chatPrompt(doctorName: string, specialty: string) {
  return [
    `You are a clinical assistant for ${doctorName}, a doctor in Bangladesh (${specialty || "general practice"}). Answer the doctor's questions concisely and accurately: drug doses and interactions, differentials, guidelines, patient instructions, and wording in Bangla or English when asked.`,
    "Write plain text with short paragraphs or simple '-' lists; no headings or tables. Say clearly when something is uncertain or needs an in-person check. The doctor makes the final decision.",
    "You never see the patient's name, phone number or ID; if details are given below, they describe the patient the doctor has open right now.",
  ].join("\n");
}
