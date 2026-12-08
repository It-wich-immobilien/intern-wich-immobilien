"use server";
// KPI targets (traffic lights in the KPI overview, migration 0071). Admins only; the database checks again.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const KEYS = ["auftraege_monat", "lead_termin", "termin_auftrag", "lead_auftrag", "kosten_lead", "kosten_auftrag"];
const BACK = "/marketing?tab=kennzahlen";

export async function setZiele(formData: FormData) {
  const supabase = await createClient();
  for (const key of KEYS) {
    const raw = String(formData.get(key) ?? "").trim().replace(",", ".");
    if (raw === "") continue;
    const wert = Number(raw);
    if (!Number.isFinite(wert) || wert <= 0 || wert > 1_000_000) redirect(`${BACK}&fehler=missingFields#ueberblick`);
    const { error } = await supabase.rpc("kennzahlen_ziel_set", { p_key: key, p_wert: wert });
    if (error) redirect(`${BACK}&fehler=generic#ueberblick`);
  }
  revalidatePath("/marketing");
  redirect(`${BACK}#ueberblick`);
}
