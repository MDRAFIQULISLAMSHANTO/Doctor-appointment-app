import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { DoctorSignUp } from "@/components/auth/DoctorSignUp";

export const metadata: Metadata = { title: "Create your practice" };

export default function DoctorRegisterPage() {
  return <AuthShell><DoctorSignUp /></AuthShell>;
}
