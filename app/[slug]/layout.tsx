import { createServiceClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { isReservedSlug } from "@/lib/slugs";

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

export default async function DoctorLayout({ children, params }: Props) {
  const { slug } = await params;

  // Don't intercept platform-level routes
  if (isReservedSlug(slug)) return <>{children}</>;

  const supabase = createServiceClient();
  const { data: doctor } = await supabase
    .from("doctors")
    .select("id, slug, name, specialty")
    .eq("slug", slug)
    .eq("active", true)
    .single();

  if (!doctor) notFound();
  return <>{children}</>;
}
