import type { Metadata } from "next";
import { Landing } from "@/components/marketing/Landing";

const title = "BookMyDoc: your chamber, on your phone";
const description = "Online booking, the day's patient list and prescriptions, for doctors who run their own chamber. Free for up to 30 appointments a month.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "BookMyDoc", type: "website" },
};

export default function HomePage() {
  return <Landing />;
}
