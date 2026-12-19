import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getDoctor, schemaReady } from "@/lib/doctor/server";

// Walk-ins now start from "New visit" in the workspace.
export default async function ClassicNewAppointmentLayout({ children }: { children: ReactNode }) {
  const ctx = await getDoctor();
  if (ctx && (await schemaReady(ctx.svc))) redirect("/doctor?new=1");
  return children;
}
