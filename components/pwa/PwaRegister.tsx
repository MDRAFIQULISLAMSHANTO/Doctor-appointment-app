"use client";
// Registers the service worker and starts listening for the install offer.
import { useEffect } from "react";
import { capturePwaEvents } from "@/lib/pwa";

let started = false;

export function PwaRegister() {
  useEffect(() => {
    if (started) return;
    started = true;
    capturePwaEvents();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }, []);
  return null;
}
