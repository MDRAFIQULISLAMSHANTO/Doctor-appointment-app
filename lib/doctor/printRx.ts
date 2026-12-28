"use client";
// Printed prescription: the classic Bangladeshi two-column pad (findings on the
// left, ℞ on the right) with the Patient ID barcode in the patient strip.
// Everything typed by people is escaped before it goes into the page.
import { barcodeSvg } from "@/components/doctor/Barcode";
import { DEFAULT_BRAND, ownBrandColor } from "@/lib/brand";
import { fullDate } from "./format";
import type { Medicine, Patient, Vitals } from "./types";

export type PrintDoctor = { name: string; specialty?: string | null; hospital?: string | null; address?: string | null; city?: string | null; phone?: string | null; theme_color?: string | null };
export type PrintRx = {
  date: string;
  complaints?: string | null;
  diagnosis?: string | null;
  investigations?: string | null;
  advice?: string | null;
  notes?: string | null;
  medicines: Medicine[];
  vitals?: Vitals | null;
  next_appointment_date?: string | null;
};

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const lines = (v: string | null | undefined) => esc(v).replace(/\n/g, "<br>");
const safeColor = (c?: string | null) => ownBrandColor(c) ?? DEFAULT_BRAND;

function section(title: string, body: string | null | undefined) {
  if (!body || !body.trim()) return "";
  return `<section><h3>${esc(title)}</h3><p>${lines(body)}</p></section>`;
}

export function prescriptionHtml(doctor: PrintDoctor, patient: Patient, rx: PrintRx) {
  const color = safeColor(doctor.theme_color);
  const v = rx.vitals ?? {};
  const vitals = [
    v.bp && `BP ${esc(v.bp)} mmHg`,
    v.pulse && `Pulse ${esc(v.pulse)}/min`,
    v.temp && `Temp ${esc(v.temp)}°F`,
    v.weight && `Wt ${esc(v.weight)} kg`,
    v.spo2 && `SpO₂ ${esc(v.spo2)}%`,
  ].filter(Boolean);
  const code = patient.patient_code ?? "";
  const meds = rx.medicines
    .filter((m) => m.name.trim())
    .map(
      (m, i) => `<li><div class="med"><b>${i + 1}. ${esc(m.name)}</b>${m.dosage ? ` <span>${esc(m.dosage)}</span>` : ""}</div>
        <div class="dose">${[m.frequency, m.instructions, m.duration].filter(Boolean).map(esc).join(" &nbsp;·&nbsp; ")}</div></li>`,
    )
    .join("");
  const sexAge = [patient.age != null ? `${esc(patient.age)} y` : "", patient.gender ? esc(patient.gender[0].toUpperCase() + patient.gender.slice(1)) : ""].filter(Boolean).join(" / ");

  return `<!doctype html><html><head><meta charset="utf-8"><title>Prescription · ${esc(patient.name)}</title>
<style>
  @page { size: A4; margin: 12mm 12mm 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 12.5px/1.5 "Inter", "Noto Sans Bengali", system-ui, sans-serif; color: #171717; }
  header { display: flex; justify-content: space-between; gap: 24px; padding-bottom: 10px; border-bottom: 2px solid ${color}; }
  header h1 { margin: 0; font-size: 20px; color: ${color}; letter-spacing: -0.01em; }
  header .muted { color: #525252; }
  header .right { text-align: right; }
  .strip { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 16px; padding: 10px 0; border-bottom: 1px solid #e5e5e5; }
  .strip dl { display: flex; flex-wrap: wrap; gap: 4px 22px; margin: 0; }
  .strip dt { color: #737373; font-size: 11px; }
  .strip dd { margin: 0; font-weight: 600; }
  .code { text-align: center; }
  .code svg { display: block; height: 34px; }
  .code small { font: 600 11px/1.2 ui-monospace, monospace; letter-spacing: 0.08em; }
  main { display: grid; grid-template-columns: 34% 1fr; min-height: 175mm; }
  .col-l { padding: 12px 14px 12px 0; border-right: 1px solid #e5e5e5; }
  .col-r { padding: 12px 0 12px 18px; }
  h3 { margin: 0 0 2px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: ${color}; }
  section { margin-bottom: 12px; }
  section p { margin: 0; }
  .rx { font: 700 28px/1 serif; color: ${color}; margin: 0 0 8px; }
  ol { list-style: none; margin: 0 0 14px; padding: 0; }
  ol li { padding: 6px 0; border-bottom: 1px dashed #e5e5e5; }
  .med span { color: #525252; }
  .dose { color: #404040; padding-left: 16px; }
  footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 18px; color: #737373; font-size: 10.5px; }
  .sign { text-align: center; min-width: 180px; border-top: 1px solid #a3a3a3; padding-top: 4px; color: #171717; font-size: 12px; }
</style></head><body>
<header>
  <div><h1>${esc(doctor.name)}</h1>${doctor.specialty ? `<div class="muted">${esc(doctor.specialty)}</div>` : ""}</div>
  <div class="right muted">${doctor.hospital ? `<div><b style="color:#171717">${esc(doctor.hospital)}</b></div>` : ""}${doctor.address ? `<div>${esc(doctor.address)}${doctor.city ? `, ${esc(doctor.city)}` : ""}</div>` : ""}${doctor.phone ? `<div>${esc(doctor.phone)}</div>` : ""}</div>
</header>
<div class="strip">
  <dl>
    <div><dt>Patient</dt><dd>${esc(patient.name)}</dd></div>
    ${sexAge ? `<div><dt>Age / Sex</dt><dd>${sexAge}</dd></div>` : ""}
    ${patient.phone ? `<div><dt>Phone</dt><dd>${esc(patient.phone)}</dd></div>` : ""}
    <div><dt>Date</dt><dd>${esc(fullDate(rx.date))}</dd></div>
  </dl>
  ${code ? `<div class="code">${barcodeSvg(code)}<small>${esc(code)}</small></div>` : ""}
</div>
<main>
  <div class="col-l">
    ${section("Chief complaints", rx.complaints)}
    ${vitals.length ? `<section><h3>On examination</h3><p>${vitals.join("<br>")}</p></section>` : ""}
    ${section("Diagnosis", rx.diagnosis)}
    ${section("Investigations", rx.investigations)}
    ${patient.allergies ? section("Allergies", patient.allergies) : ""}
  </div>
  <div class="col-r">
    <p class="rx">℞</p>
    ${meds ? `<ol>${meds}</ol>` : ""}
    ${section("Advice", rx.advice)}
    ${section("Notes", rx.notes)}
    ${rx.next_appointment_date ? `<section><h3>Next visit</h3><p>${esc(fullDate(rx.next_appointment_date))}</p></section>` : ""}
  </div>
</main>
<footer><span>${code ? `Bring this prescription next time · Patient ID ${esc(code)}` : ""}${code && patient.portal_code ? `<br>See your prescriptions online at ${esc(location.host)}/patient · Portal code <b style="color:#171717;font-family:ui-monospace,monospace;letter-spacing:0.06em">${esc(patient.portal_code)}</b>` : ""}</span><span class="sign">${esc(doctor.name)}</span></footer>
</body></html>`;
}

/** Prints through a hidden frame, so the doctor never leaves the workspace. */
export function printPrescription(doctor: PrintDoctor, patient: Patient, rx: PrintRx) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(prescriptionHtml(doctor, patient, rx));
  doc.close();
  const done = () => setTimeout(() => frame.remove(), 1000);
  frame.contentWindow!.addEventListener("afterprint", done);
  setTimeout(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    // Some browsers never fire afterprint for frames.
    setTimeout(done, 60_000);
  }, 250);
}
