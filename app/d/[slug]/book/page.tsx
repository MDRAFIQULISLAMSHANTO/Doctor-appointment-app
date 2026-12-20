// Older address of a doctor's page: it now lives at /<slug>.
import { permanentRedirect } from "next/navigation";

export default async function OldDoctorPage({ params }: { params: Promise<{ slug: string }> }) {
  permanentRedirect(`/${encodeURIComponent((await params).slug)}`);
}
