// Old patient sign-in address: everyone now signs in at /login.
import { redirect } from "next/navigation";

type Props = { searchParams: Promise<{ next?: string }> };

export default async function OldPatientLogin({ searchParams }: Props) {
  const { next } = await searchParams;
  redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
}
