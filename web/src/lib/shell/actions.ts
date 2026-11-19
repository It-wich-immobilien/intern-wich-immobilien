"use server";
// "Ansicht als …" starten / beenden (nur Admins). Start und Ende werden mit Namen protokolliert.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { VIEW_AS_COOKIE } from "./viewer";

export async function startViewAs(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_view_as", { p_user: userId });
  if (error) redirect(`/admin/personen/${userId}?fehler=notAllowed`);
  await supabase.rpc("admin_view_as_log", { p_user: userId, p_start: true });
  (await cookies()).set(VIEW_AS_COOKIE, userId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 8 });
  redirect("/");
}

export async function endViewAs() {
  const jar = await cookies();
  const userId = jar.get(VIEW_AS_COOKIE)?.value;
  if (userId) {
    const supabase = await createClient();
    await supabase.rpc("admin_view_as_log", { p_user: userId, p_start: false });
  }
  jar.delete(VIEW_AS_COOKIE);
  redirect(userId ? `/admin/personen/${userId}` : "/admin/personen");
}
