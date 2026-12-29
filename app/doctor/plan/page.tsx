import type { Metadata } from "next";
import { Plan } from "@/components/doctor/pages/Plan";

export const metadata: Metadata = { title: "Plan" };

export default function PlanPage() {
  return <Plan />;
}
