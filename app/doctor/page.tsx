import type { Metadata } from "next";
import { Workspace } from "@/components/doctor/workspace/Workspace";

export const metadata: Metadata = { title: "Today" };

export default function DoctorToday() {
  return <Workspace />;
}
