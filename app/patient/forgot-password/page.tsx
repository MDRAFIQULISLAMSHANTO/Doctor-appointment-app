// Moved: one password reset for doctors and patients.
import { redirect } from "next/navigation";

export default function OldForgot() {
  redirect("/forgot-password");
}
