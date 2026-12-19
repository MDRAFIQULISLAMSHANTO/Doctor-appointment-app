// The super admin signs in on the same page as everyone else.
import { redirect } from "next/navigation";

export default function OldSuperAdminLogin() {
  redirect("/login?next=/super-admin");
}
