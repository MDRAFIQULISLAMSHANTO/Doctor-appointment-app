import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ToastProvider } from "@/components/ds/Toast";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { LangProvider } from "@/components/i18n/LangProvider";
import { getLang } from "@/lib/i18n-server";

// Design-system typeface, with Noto Sans Bengali as the Bangla fallback
// (patient names, dosing in Bangla). Both are variable fonts kept in
// app/fonts (SIL Open Font License), so builds don't download them.
const inter = localFont({ src: "./fonts/inter-latin-var.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const bengali = localFont({ src: "./fonts/noto-sans-bengali-var.woff2", weight: "100 900", variable: "--font-bengali", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://bookmydoc.online"),
  title: {
    default: "BookMyDoc: your practice, online",
    template: "%s · BookMyDoc",
  },
  description:
    "BookMyDoc gives every doctor their own booking page, a live patient queue, fast digital prescriptions with AI help, and clear reports. Works on any phone.",
  applicationName: "BookMyDoc",
  icons: {
    icon: [{ url: "/logo-icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "BookMyDoc", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1e6fd9",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} data-brand="bookmydoc" data-theme="light" className={`h-full ${inter.variable} ${bengali.variable}`}>
      <body className="min-h-full flex flex-col antialiased">
        <LangProvider lang={lang}>
          <ToastProvider>{children}</ToastProvider>
        </LangProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
