// Morning check (migration 0085): did the automatic jobs run? Loaded for /admin/morgen-check and the dashboard card.
import { createClient } from "@/lib/supabase/server";

export const CHECK_KEYS = ["meta", "vibetrack", "onoffice", "akquise", "ki", "anton"] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];
export type Check = { key: CheckKey; status: "ok" | "warn" | "fail"; zuletzt: string | null; detail: unknown };
export type MorgenCheck = { checks: Check[]; abo: boolean };

export async function ladeMorgenCheck(): Promise<MorgenCheck | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("morgen_check");
  if (error || !data) return null;
  return data as MorgenCheck;
}

// where the logs are on the server (dev and prod have their own folder)
export function logOrdner() {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes("znfbintkkbzwzcsaqcit") ? "/opt/wich-intern-dev/shared" : "/opt/wich-intern/shared";
}
