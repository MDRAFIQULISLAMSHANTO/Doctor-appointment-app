import type { MetadataRoute } from "next";

// Lets doctors and patients install BookMyDoc on their phone or computer.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BookMyDoc",
    short_name: "BookMyDoc",
    description: "Appointments, the live queue, prescriptions and reports for your practice.",
    start_url: "/login?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0d7a66",
    categories: ["medical", "health", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today", url: "/doctor", description: "Today's patients" },
      { name: "My visits", url: "/patient", description: "Your bookings and prescriptions" },
    ],
  };
}
