// "My page": the doctor fills in their public page template.
import type { Metadata } from "next";
import { MyPage, type PageDraft } from "@/components/doctor/pages/MyPage";
import { getDoctor } from "@/lib/doctor/server";
import { feesOf } from "@/lib/fees";
import { cleanChambers, cleanContacts, cleanEducation, cleanSections, cleanTags, PAGE_COLOURS } from "@/lib/page";
import { ownBrandColor } from "@/lib/brand";
import { has012 } from "@/lib/schema";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "My page" };

const str = (v: unknown) => (typeof v === "string" ? v : "");

export default async function MyPagePage() {
  const ctx = await getDoctor();
  if (!ctx) redirect("/login?next=/doctor/page");
  const d = ctx.doctor;
  const own = ownBrandColor(d.theme_color as string | null);
  const draft: PageDraft = {
    slug: d.slug,
    photo_url: (d.photo_url as string | null) ?? null,
    name: d.name, specialty: d.specialty,
    degrees: str(d.degrees), bmdc_no: str(d.bmdc_no),
    experience_years: d.experience_years ? String(d.experience_years) : d.stats?.experience ? String(Number.parseInt(String(d.stats.experience), 10) || "") : "",
    languages: cleanTags(d.languages, 6), expertise: cleanTags(d.expertise, 16),
    theme_color: own && PAGE_COLOURS.some((c) => c.hex === own) ? own : own ?? PAGE_COLOURS[0].hex,
    chamber_name: str(d.chamber_name) || str(d.hospital), address: str(d.address), area: str(d.area), district: str(d.district) || str(d.city),
    landmark: str(d.landmark), chamber_phone: str(d.chamber_phone) || str(d.phone), map_url: str(d.map_url),
    other_chambers: cleanChambers(d.other_chambers),
    fees: feesOf(d as { fees?: unknown; services?: unknown }).map((f) => ({ id: f.id, name: f.name, fee: f.fee === null ? "" : String(f.fee), follow_up_days: f.follow_up_days ? String(f.follow_up_days) : "" })),
    online_visits: d.online_visits === true, online_pay_number: str(d.online_pay_number), online_pay_method: d.online_pay_method === "nagad" ? "nagad" : "bkash",
    bio: str(d.bio),
    education: cleanEducation(d.education), contacts: cleanContacts(d.contacts), public_email: str(d.public_email),
    page_sections: cleanSections(d.page_sections),
    notice: str(d.notice), notice_until: str(d.notice_until),
    published: d.published !== false, bookings_paused: d.bookings_paused === true,
  };
  return <MyPage initial={draft} full={await has012(ctx.svc)} />;
}
