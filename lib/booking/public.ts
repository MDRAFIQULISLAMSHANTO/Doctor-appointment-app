// The doctor as patients see them on the public page and in booking.
import "server-only";
import { cache } from "react";
import { createServiceClient } from "@/lib/supabase/server";
import { feesOf, type Fee } from "@/lib/fees";
import { cleanChambers, cleanContacts, cleanEducation, cleanSections, cleanTags, cleanUrl, type Contact, type Education, type OtherChamber, type PageSection } from "@/lib/page";
import { clinicNow } from "./slots";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export type PublicDoctor = {
  id: string; slug: string; name: string; specialty: string; degrees: string | null;
  photo_url: string | null; bio: string | null;
  chamber: string | null; address: string | null; landmark: string | null; phone: string | null; map_url: string | null;
  fees: Fee[]; online: boolean; online_pay: { number: string; method: string | null } | null;
  theme_color: string | null;
  bmdc_no: string | null; experience_years: number | null; languages: string[]; expertise: string[];
  education: Education[]; contacts: Contact[]; other_chambers: OtherChamber[]; sections: PageSection[];
  notice: string | null; email: string | null;
};

/** Active doctors by link. Unpublished pages are found too; the page decides what to show. */
export const findDoctor = cache(async (slug: string) => {
  const { data } = await createServiceClient().from("doctors").select("*").eq("slug", slug).eq("active", true).maybeSingle();
  return (data as Row | null) ?? null;
});

function years(d: Row): number | null {
  const n = Number.parseInt(String(d.experience_years ?? d.stats?.experience ?? ""), 10);
  return n > 0 && n < 80 ? n : null;
}

export function toPublic(d: Row): PublicDoctor {
  const place = [d.address, d.area, d.district || d.city].map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean);
  const today = clinicNow().date;
  const noticeLive = typeof d.notice === "string" && d.notice.trim() && (!d.notice_until || d.notice_until >= today);
  return {
    id: d.id, slug: d.slug, name: d.name, specialty: d.specialty, degrees: d.degrees || null,
    photo_url: d.photo_url || null, bio: d.bio || null,
    chamber: d.chamber_name || d.hospital || null,
    address: [...new Set(place)].join(", ") || null,
    landmark: d.landmark || null,
    phone: d.chamber_phone || d.phone || null,
    map_url: cleanUrl(d.map_url) || null,
    fees: feesOf(d),
    online: d.online_visits === true,
    online_pay: d.online_pay_number ? { number: d.online_pay_number, method: d.online_pay_method ?? null } : null,
    theme_color: d.theme_color ?? null,
    bmdc_no: d.bmdc_no || null,
    experience_years: years(d),
    languages: cleanTags(d.languages, 6),
    expertise: cleanTags(d.expertise, 16),
    education: cleanEducation(d.education),
    contacts: cleanContacts(d.contacts),
    other_chambers: cleanChambers(d.other_chambers),
    sections: cleanSections(d.page_sections),
    notice: noticeLive ? String(d.notice).trim().slice(0, 300) : null,
    email: d.public_email || null,
  };
}
