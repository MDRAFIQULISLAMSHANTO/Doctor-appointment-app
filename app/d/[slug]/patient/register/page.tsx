// Old clinic-scoped sign-up. One account works for every doctor now.
import { redirect } from "next/navigation";

export default async function OldRegister({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/patient/register?next=${encodeURIComponent(`/${slug}`)}`);
}
