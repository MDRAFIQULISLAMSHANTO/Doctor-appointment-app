import type { Metadata } from "next";
import { Help } from "@/components/doctor/pages/Help";

export const metadata: Metadata = { title: "Help" };

export default function HelpPage() {
  return <Help />;
}
