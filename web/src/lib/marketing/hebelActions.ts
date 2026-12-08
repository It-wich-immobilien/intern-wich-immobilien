"use server";
// Impact level and minutes per kind of task on "Heute" (migration 0080). Admins only; the database checks again.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HEUTE_ARTEN } from "@/lib/marketing/heute";

const BACK = "/marketing?tab=heute";
const MINUTEN = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60];

export async function setHebel(formData: FormData) {
  const supabase = await createClient();
  for (const art of HEUTE_ARTEN) {
    const stufe = Number(formData.get(`stufe_${art}`));
    const minuten = Number(formData.get(`min_${art}`));
    if (!formData.has(`stufe_${art}`)) continue;
    if (![1, 2, 3].includes(stufe) || !MINUTEN.includes(minuten)) redirect(`${BACK}&fehler=missingFields#hebel`);
    const { error } = await supabase.rpc("marketing_hebel_set", { p_art: art, p_stufe: stufe, p_minuten: minuten });
    if (error) redirect(`${BACK}&fehler=generic#hebel`);
  }
  revalidatePath("/marketing");
  redirect(`${BACK}&ok=hebel#hebel`);
}

export async function resetHebel() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("marketing_hebel_set", { p_art: "-" });
  if (error) redirect(`${BACK}&fehler=generic#hebel`);
  revalidatePath("/marketing");
  redirect(`${BACK}&ok=hebel#hebel`);
}
