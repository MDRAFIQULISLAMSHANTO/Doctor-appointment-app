// PATCH /api/doctor/page — the doctor saves "My page": everything their public
// page shows. Before migration 012 only the older columns are saved, and the
// answer says so (partial: true), so the editor can tell the doctor.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { cleanFees } from "@/lib/fees";
import { cleanChambers, cleanContacts, cleanEducation, cleanSections, cleanTags, cleanUrl, isPageColour, LIMITS, phoneDigits } from "@/lib/page";
import { has012 } from "@/lib/schema";

const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const long = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const orNull = (v: string) => v || null;

export async function PATCH(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const b = await req.json().catch(() => ({}));

  const name = s(b.name, 120);
  const specialty = s(b.specialty, 160);
  if (!name) return bad("Your name can't be empty.");
  if (!specialty) return bad("Your specialty can't be empty.");
  const email = s(b.public_email, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("Check the email address.");
  const years = Number.parseInt(String(b.experience_years ?? ""), 10);
  const payNumber = phoneDigits(b.online_pay_number);
  if (b.online_visits === true && payNumber && !/^01[3-9]\d{8}$/.test(payNumber.replace(/^\+?880/, "0"))) return bad("Enter the bKash or Nagad number as 11 digits, like 01712345678.");
  const notice = s(b.notice, 300);
  const noticeUntil = typeof b.notice_until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.notice_until) ? b.notice_until : null;

  // Columns every database has.
  const legacy: Record<string, unknown> = {
    name, specialty,
    bio: orNull(long(b.bio, 2000)),
    hospital: orNull(s(b.chamber_name, 160)),
    address: orNull(s(b.address, 240)),
    city: orNull(s(b.district, 80)),
    phone: orNull(phoneDigits(b.chamber_phone)),
  };
  if (isPageColour(b.theme_color)) legacy.theme_color = b.theme_color.toLowerCase();

  const v12 = await has012(ctx.svc);
  const patch: Record<string, unknown> = { ...legacy };
  if (v12) {
    Object.assign(patch, {
      degrees: orNull(s(b.degrees, 200)),
      bmdc_no: orNull(s(b.bmdc_no, 30)),
      experience_years: years > 0 && years < 80 ? years : null,
      languages: cleanTags(b.languages, LIMITS.languages, 30),
      expertise: cleanTags(b.expertise, LIMITS.expertise),
      chamber_name: orNull(s(b.chamber_name, 160)),
      area: orNull(s(b.area, 120)),
      district: orNull(s(b.district, 80)),
      landmark: orNull(s(b.landmark, 160)),
      chamber_phone: orNull(phoneDigits(b.chamber_phone)),
      map_url: orNull(cleanUrl(b.map_url)),
      other_chambers: cleanChambers(b.other_chambers),
      contacts: cleanContacts(b.contacts),
      education: cleanEducation(b.education),
      page_sections: cleanSections(b.page_sections),
      fees: cleanFees(b.fees),
      online_visits: b.online_visits === true,
      online_pay_number: orNull(payNumber),
      online_pay_method: b.online_pay_method === "nagad" ? "nagad" : payNumber ? "bkash" : null,
      notice: orNull(notice),
      notice_until: notice ? noticeUntil : null,
      public_email: orNull(email),
      bookings_paused: b.bookings_paused === true,
    });
    if (typeof b.published === "boolean") {
      patch.published = b.published;
      // Publishing again is how a doctor who left comes back.
      if (b.published) Object.assign(patch, { left_at: null, leave_reason: null });
      if (b.published && ctx.doctor.published === false) patch.published_at = new Date().toISOString();
    }
  }

  const { error } = await ctx.svc.from("doctors").update(patch).eq("id", ctx.doctor.id);
  if (error) return bad("Couldn't save your page. Try again.", 500);
  return NextResponse.json({ ok: true, partial: !v12 });
}
