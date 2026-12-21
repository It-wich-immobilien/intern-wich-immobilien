"use server";
// Ad categories per Meta campaign (WICH-7.5, Niclas 07.12.2026, migration 0069).
// Admins only; every function checks again in the database (is_admin).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const KATEGORIEN = ["suchauftrag", "erstgespraech", "retargeting", "vertrauen", "haus", "personal"];
const BACK = "/marketing?tab=kennzahlen";

// one campaign: set, change or remove ("") its category
export async function setKategorie(formData: FormData) {
  const campaign = String(formData.get("campaign") ?? "").trim().slice(0, 40);
  const kategorie = String(formData.get("kategorie") ?? "").trim();
  if (!/^\d+$/.test(campaign) || (kategorie !== "" && !KATEGORIEN.includes(kategorie))) redirect(`${BACK}&fehler=missingFields&zuordnen=kat#kategorien`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("meta_kategorie_set", { p_campaign: campaign, p_kategorie: kategorie || null });
  if (error) redirect(`${BACK}&fehler=generic&zuordnen=kat#kategorien`);
  revalidatePath("/marketing");
  redirect(`${BACK}&zuordnen=kat#kategorien`);
}

// confirm all suggestions at once
export async function acceptSuggestions() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("meta_kategorie_vorschlaege_uebernehmen");
  if (error) redirect(`${BACK}&fehler=generic&zuordnen=kat#kategorien`);
  revalidatePath("/marketing");
  redirect(`${BACK}&zuordnen=kat#kategorien`);
}
