"use server";
// "Notify me in the morning if something is red" on /admin/morgen-check (migration 0085). Admins only.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function setMorgenCheckAbo(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("morgen_check_abo", { p_an: formData.get("an") === "1" });
  revalidatePath("/admin/morgen-check");
  revalidatePath("/");
  redirect(`/admin/morgen-check${error ? "?fehler=1" : "?ok=1"}`);
}
