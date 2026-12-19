import type { Metadata } from "next";
import { Bookings } from "@/components/doctor/pages/Bookings";

export const metadata: Metadata = { title: "Bookings" };

export default function BookingsPage() {
  return <Bookings />;
}
