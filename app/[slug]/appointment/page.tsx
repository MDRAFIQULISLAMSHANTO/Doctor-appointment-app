// Older booking address: booking now has its own page at /<slug>/book.
import { redirect } from "next/navigation";
import { isIsoDate } from "@/lib/booking/slots";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> };

export default async function OldBookingPage({ params, searchParams }: Props) {
  const [{ slug }, { date }] = await Promise.all([params, searchParams]);
  redirect(`/${encodeURIComponent(slug)}/book${isIsoDate(date) ? `?date=${date}` : ""}`);
}
