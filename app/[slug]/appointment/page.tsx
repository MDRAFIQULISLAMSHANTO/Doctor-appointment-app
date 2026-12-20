// Booking now happens on the doctor's page itself; old links still work.
import { redirect } from "next/navigation";
import { isIsoDate } from "@/lib/booking/slots";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> };

export default async function OldBookingPage({ params, searchParams }: Props) {
  const [{ slug }, { date }] = await Promise.all([params, searchParams]);
  redirect(`/${encodeURIComponent(slug)}${isIsoDate(date) ? `?date=${date}` : ""}#book`);
}
