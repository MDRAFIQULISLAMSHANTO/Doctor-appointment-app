// Old per-doctor patient sign-in: everyone now signs in at /login.
import { redirect } from "next/navigation";

export default function OldDSlugLogin() {
  redirect("/login?next=/patient");
}
