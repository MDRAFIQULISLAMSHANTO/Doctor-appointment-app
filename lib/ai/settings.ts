// A doctor's saved AI providers (table doctor_ai_settings, migration 011).
import "server-only";
import type { DoctorCtx } from "@/lib/doctor/server";
import { isProvider, type AiSettingsView, type ProviderView } from "./models";
import type { ProviderConfig } from "./providers";
import { keyHint, unseal } from "./secret";

export type AiRow = {
  doctor_id: string;
  enabled: boolean;
  main_provider: string | null;
  main_model: string | null;
  main_base_url: string | null;
  main_key: string | null;
  fallback_provider: string | null;
  fallback_model: string | null;
  fallback_base_url: string | null;
  fallback_key: string | null;
};

/** ready=false until migration 011 has created the table. */
export async function loadAiRow(ctx: DoctorCtx): Promise<{ ready: boolean; row: AiRow | null }> {
  const { data, error } = await ctx.svc.from("doctor_ai_settings").select("*").eq("doctor_id", ctx.doctor.id).maybeSingle();
  if (error) return { ready: false, row: null };
  return { ready: true, row: (data as AiRow | null) ?? null };
}

function slot(row: AiRow, which: "main" | "fallback"): ProviderConfig | null {
  const provider = row[`${which}_provider`];
  const model = row[`${which}_model`];
  const key = unseal(row[`${which}_key`]);
  if (!isProvider(provider) || !model || !key) return null;
  return { provider, model, key, baseUrl: row[`${which}_base_url`] };
}

export function configsOf(row: AiRow | null) {
  if (!row || !row.enabled) return { main: null, fallback: null };
  return { main: slot(row, "main"), fallback: slot(row, "fallback") };
}

function viewOf(row: AiRow, which: "main" | "fallback"): ProviderView | null {
  const provider = row[`${which}_provider`];
  if (!isProvider(provider)) return null;
  return {
    provider,
    model: row[`${which}_model`] ?? "",
    base_url: row[`${which}_base_url`],
    key_hint: keyHint(unseal(row[`${which}_key`])),
  };
}

export function viewOfRow(row: AiRow | null): AiSettingsView {
  if (!row) return { enabled: true, main: null, fallback: null };
  return { enabled: row.enabled, main: viewOf(row, "main"), fallback: viewOf(row, "fallback") };
}
