import type { Metadata } from "next";
import { Landing } from "@/components/marketing/Landing";

const title = "BookMyDoc: run your chamber from one screen";
const description = "Online booking, a live patient queue, prescriptions and reports for doctors in Bangladesh. Free for 30 appointments a month.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "BookMyDoc", type: "website" },
};

export default function HomePage() {
  return <Landing />;
}
