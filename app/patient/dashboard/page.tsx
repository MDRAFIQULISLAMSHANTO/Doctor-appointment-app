// The patient account: visits, prescriptions, family records and sign-in
// details, all served by /api/patient/* on the server.
import type { Metadata } from "next";
import { Suspense } from "react";
import { PatientPortal } from "@/components/patient/PatientPortal";

export const metadata: Metadata = { title: "Your visits", robots: { index: false } };

export default function PatientDashboardPage() {
  return <Suspense><PatientPortal /></Suspense>;
}
