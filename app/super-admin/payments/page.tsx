import Link from "next/link";
import { LangToggle, T } from "@/components/i18n/LangProvider";
import { PaymentsDesk } from "@/components/super-admin/PaymentsDesk";

export const metadata = { title: "Payments · BookMyDoc staff" };

export default function Page() {
  return (
    <div className="min-h-screen bg-background-secondary">
      <header className="flex items-center justify-between border-b border-border-tertiary bg-background-primary px-5 py-4 md:px-8">
        <div>
          <p className="text-label-2 font-semibold text-text-primary"><T en="Payments and settings" bn="পেমেন্ট ও সেটিংস" /></p>
          <p className="text-body-3 text-text-tertiary"><T en="BookMyDoc staff" bn="BookMyDoc টিম" /></p>
        </div>
        <nav className="flex items-center gap-4 text-label-3 text-text-secondary">
          <Link href="/super-admin" className="hover:text-text-primary"><T en="Doctors" bn="চিকিৎসক" /></Link>
          <Link href="/super-admin/requests" className="hover:text-text-primary"><T en="Help requests" bn="সাহায্যের অনুরোধ" /></Link>
          <LangToggle />
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-8">
        <PaymentsDesk />
      </main>
    </div>
  );
}
