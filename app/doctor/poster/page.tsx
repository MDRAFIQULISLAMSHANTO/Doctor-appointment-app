import type { Metadata } from "next";
import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { T } from "@/components/i18n/LangProvider";
import { getDoctor } from "@/lib/doctor/server";
import { PosterActions } from "@/components/doctor/PosterActions";
import { Poster, hoursLines, type Day } from "@/components/doctor/Poster";

export const metadata: Metadata = { title: "QR poster" };

export default async function PosterPage() {
  const ctx = await getDoctor();
  if (!ctx) redirect("/login?next=/doctor/poster");
  const d = ctx.doctor;
  const site = (process.env.SITE_URL || "https://bookmydoc.online").replace(/\/$/, "");
  const url = `${site}/${d.slug}`;
  const shown = url.replace(/^https?:\/\//, "");
  const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#171717", light: "#ffffff" } });
  const { data: schedule } = await ctx.svc.from("doctor_schedule").select("*").eq("doctor_id", d.id);
  const hours = hoursLines((schedule ?? []) as Day[]);
  const chamber = d.chamber_name || d.hospital;
  const address = [d.address, d.area, d.city].filter(Boolean).join(", ");
  const phone = d.chamber_phone || d.phone;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5 md:px-8 md:py-8">
      <div className="print:hidden">
        <h1 className="text-h3 font-semibold text-text-primary"><T en="QR poster" bn="QR পোস্টার" /></h1>
        <p className="mt-1 text-body-2 text-text-secondary"><T en="Print it for the chamber wall or the desk. Patients scan it with their phone camera and book a serial." bn="চেম্বারের দেয়াল বা ডেস্কের জন্য প্রিন্ট করুন। রোগীরা ফোনের ক্যামেরায় স্ক্যান করে সিরিয়াল নেবেন।" /></p>
      </div>
      <PosterActions url={url} svg={svg} slug={d.slug} name={d.name} />

      <Poster name={d.name} degrees={d.degrees} specialty={d.specialty} svg={svg} shown={shown} theme={d.theme_color} chamber={chamber} address={address} hours={hours} phone={phone} />
      <style>{`@media print { @page { size: A4; margin: 0 } body * { visibility: hidden !important } .poster, .poster * { visibility: visible !important } .poster { position: fixed; inset: 0; width: 100% !important; height: 100% !important } }`}</style>
    </div>
  );
}
