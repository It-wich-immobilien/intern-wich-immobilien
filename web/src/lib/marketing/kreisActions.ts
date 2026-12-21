"use server";
// Districts per Meta campaign (WICH-7.8, migration 0078). Admins only; the database checks again.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const BACK = "/marketing?tab=kennzahlen";

export async function setKreise(formData: FormData) {
  const campaign = String(formData.get("campaign") ?? "").trim().slice(0, 40);
  const kreise = formData.getAll("kreis").map((k) => String(k)).slice(0, 10);
  const lk = String(formData.get("lk") ?? "");
  if (!/^\d+$/.test(campaign)) redirect(`${BACK}&fehler=missingFields&zuordnen=lk#landkreise`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("meta_kreis_set", { p_campaign: campaign, p_kreise: kreise });
  if (error) redirect(`${BACK}&fehler=generic&zuordnen=lk#landkreise`);
  revalidatePath("/marketing");
  redirect(`${BACK}${lk ? `&lk=${lk}` : ""}&zuordnen=lk#landkreise`);
}

export async function acceptKreisSuggestions() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("meta_kreis_vorschlaege_uebernehmen");
  if (error) redirect(`${BACK}&fehler=generic&zuordnen=lk#landkreise`);
  revalidatePath("/marketing");
  redirect(`${BACK}&zuordnen=lk#landkreise`);
}
