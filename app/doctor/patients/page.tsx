import type { Metadata } from "next";
import { Patients } from "@/components/doctor/pages/Patients";

export const metadata: Metadata = { title: "Patients" };

export default function PatientsPage() {
  return <Patients />;
}
