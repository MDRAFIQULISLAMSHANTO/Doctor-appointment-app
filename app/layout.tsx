import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ds/Toast";
import { PwaRegister } from "@/components/pwa/PwaRegister";

// Design-system typeface, with Noto Sans Bengali as the Bangla fallback
// (patient names, dosing in Bangla).
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter" });
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], weight: ["400", "500", "600", "700"], variable: "--font-bengali" });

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
  themeColor: "#0d7a66",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-brand="bookmydoc" data-theme="light" className={`h-full ${inter.variable} ${bengali.variable}`}>
      <body className="min-h-full flex flex-col antialiased">
        <ToastProvider>{children}</ToastProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
