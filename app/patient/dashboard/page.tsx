// Patient portal: visits, prescriptions, family records and account, all
// served by /api/patient/* on the server.
import type { Metadata } from "next";
import { PatientPortal } from "@/components/patient/PatientPortal";

export const metadata: Metadata = { title: "My health records · BookMyDoc" };

export default function PatientDashboardPage() {
  return <PatientPortal />;
}
