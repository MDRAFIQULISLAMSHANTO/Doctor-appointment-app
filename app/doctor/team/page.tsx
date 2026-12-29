import type { Metadata } from "next";
import { Team } from "@/components/doctor/pages/Team";

export const metadata: Metadata = { title: "Assistant" };

export default function TeamPage() {
  return <Team />;
}
