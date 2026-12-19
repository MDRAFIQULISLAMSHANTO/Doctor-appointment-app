import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getDoctor, schemaReady } from "@/lib/doctor/server";

// The classic dashboard stays until the database update (migration 010) has
// run; after that, doctors are taken to the new one-screen workspace.
export default async function ClassicDashboardLayout({ children }: { children: ReactNode }) {
  const ctx = await getDoctor();
  if (ctx && (await schemaReady(ctx.svc))) redirect("/doctor");
  return children;
}
