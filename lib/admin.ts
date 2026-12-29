// The BookMyDoc super admin, decided on the server from SUPER_ADMIN_EMAIL.
import "server-only";
import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function getSuperAdmin() {
  const admin = process.env.SUPER_ADMIN_EMAIL;
  if (!admin) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email || user.email.toLowerCase() !== admin.toLowerCase()) return null;
  return { user, svc: createServiceClient() };
}

export const notAdmin = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
