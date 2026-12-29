import Link from "next/link";
import { PaymentsDesk } from "@/components/super-admin/PaymentsDesk";

export const metadata = { title: "Payments · BookMyDoc staff" };

export default function Page() {
  return (
    <div className="min-h-screen bg-background-secondary">
      <header className="flex items-center justify-between border-b border-border-tertiary bg-background-primary px-5 py-4 md:px-8">
        <div>
          <p className="text-label-2 font-semibold text-text-primary">Payments and settings</p>
          <p className="text-body-3 text-text-tertiary">BookMyDoc staff</p>
        </div>
        <nav className="flex items-center gap-4 text-label-3 text-text-secondary">
          <Link href="/super-admin" className="hover:text-text-primary">Doctors</Link>
          <Link href="/super-admin/requests" className="hover:text-text-primary">Help requests</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-8">
        <PaymentsDesk />
      </main>
    </div>
  );
}
