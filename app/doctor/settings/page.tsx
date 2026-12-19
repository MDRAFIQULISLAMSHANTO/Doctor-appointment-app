import type { Metadata } from "next";
import { Settings } from "@/components/doctor/pages/Settings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <Settings />;
}
