// Who is looking at a public page: nobody signed in, a patient, the doctor
// whose page it is, or another BookMyDoc user. Decides the header link and
// whether the owner sees their own unpublished page.
import "server-only";
import { roleOf } from "@/lib/auth/identity";
import type { Viewer } from "@/components/public/PublicFrame";
import { createClient } from "@/lib/supabase/server";

export type ViewerInfo = { kind: "guest" | "patient" | "owner" | "other"; frame: Viewer; userId: string | null };

export async function viewerOf(ownerId: string | null | undefined): Promise<ViewerInfo> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { kind: "guest", frame: "guest", userId: null };
  if (ownerId && user.id === ownerId) return { kind: "owner", frame: "doctor", userId: user.id };
  const role = await roleOf(user.id, user.email);
  if (role === "patient") return { kind: "patient", frame: "patient", userId: user.id };
  return { kind: "other", frame: role ? "doctor" : "guest", userId: user.id };
}
