// Old doctor sign-in address: everyone now signs in at /login.
import { redirect } from "next/navigation";

type Props = { searchParams: Promise<{ next?: string }> };

export default async function OldDoctorLogin({ searchParams }: Props) {
  const { next } = await searchParams;
  redirect(`/login?next=${encodeURIComponent(next ?? "/doctor")}`);
}
