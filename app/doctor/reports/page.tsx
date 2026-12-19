import type { Metadata } from "next";
import { Reports } from "@/components/doctor/pages/Reports";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return <Reports />;
}
