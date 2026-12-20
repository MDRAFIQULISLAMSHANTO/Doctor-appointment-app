// Older per-doctor patient dashboard: every patient now uses one portal.
import { redirect } from "next/navigation";

export default function OldPatientDashboard() {
  redirect("/patient");
}
