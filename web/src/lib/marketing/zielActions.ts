"use server";
// KPI targets (traffic lights in the KPI overview, migrations 0071/0081): target, minimum (higher-is-better targets)
// and yellow limit (costs). Admins only; the database checks again.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const KEYS = ["auftraege_monat", "lead_termin", "termin_auftrag", "lead_auftrag", "kosten_lead", "roas"];
const BACK = "/marketing?tab=kennzahlen";

// "" → null (not set), otherwise a positive number (comma or point)
function zahl(formData: FormData, name: string): number | null | "bad" {
  const raw = String(formData.get(name) ?? "").trim().replace(",", ".");
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? n : "bad";
}

export async function setZiele(formData: FormData) {
  const supabase = await createClient();
  for (const key of KEYS) {
    if (!formData.has(key)) continue;
    const wert = zahl(formData, key);
    // since 09.12.2026 the entered value IS the fixed minimum; the target is calculated (average of three months)
    const minimum = wert;
    const gelb = zahl(formData, `${key}_gelb`);
    if (wert === null) continue;
    if (wert === "bad" || minimum === "bad" || gelb === "bad") redirect(`${BACK}&fehler=missingFields#ueberblick`);
    const { error } = await supabase.rpc("kennzahlen_ziel_setzen", { p_key: key, p_wert: wert, p_minimum: minimum, p_gelb_bis: gelb });
    if (error) redirect(`${BACK}&fehler=generic#ueberblick`);
  }
  revalidatePath("/marketing");
  redirect(`${BACK}#ueberblick`);
}
