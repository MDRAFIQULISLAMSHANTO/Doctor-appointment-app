"use client";
// The signed-in doctor, shared by every screen in the doctor area.
import { createContext, useContext, type ReactNode } from "react";
import type { Fee } from "@/lib/fees";
import { currencySymbol } from "@/lib/currency";

export type DoctorInfo = {
  id: string;
  name: string;
  slug: string;
  specialty: string;
  email?: string | null;
  phone?: string | null;
  hospital?: string | null;
  address?: string | null;
  city?: string | null;
  bio?: string | null;
  currency?: string | null;
  theme_color?: string | null;
  photo_url?: string | null;
  plan?: string | null;
  sms_language?: "en" | "bn";
  /** When the doctor left BookMyDoc for good. */
  left_at?: string | null;
  /** The services and fees on the doctor's page. */
  fees: Fee[];
  /** Migration 012 is in: payments, sessions and calling work. */
  full: boolean;
};

type Ctx = { doctor: DoctorInfo; symbol: string };
const DoctorCtx = createContext<Ctx | null>(null);

export function DoctorProvider({ doctor, children }: { doctor: DoctorInfo; children: ReactNode }) {
  return <DoctorCtx.Provider value={{ doctor, symbol: currencySymbol(doctor.currency) }}>{children}</DoctorCtx.Provider>;
}

export function useDoctor() {
  const c = useContext(DoctorCtx);
  if (!c) throw new Error("useDoctor must be used inside the doctor area");
  return c;
}
