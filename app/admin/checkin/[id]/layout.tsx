import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getDoctor, schemaReady } from "@/lib/doctor/server";

// Check-in and the prescription now happen on one screen in the workspace.
export default async function ClassicCheckinLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const ctx = await getDoctor();
  if (ctx && (await schemaReady(ctx.svc))) {
    const { id } = await params;
    redirect(`/doctor?visit=${encodeURIComponent(id)}`);
  }
  return children;
}
