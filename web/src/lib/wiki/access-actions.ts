"use server";
// Wiki: who may see / edit a page, and confidential areas.
// The database functions wiki_set_access / wiki_set_confidential check every rule again.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function str(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}
function all(formData: FormData, name: string) {
  return formData.getAll(name).map((v) => String(v)).filter(Boolean);
}
function errorCode(message: string | undefined) {
  if (!message) return "generic";
  if (message.includes("mindestens eine Person")) return "needPerson";
  if (message.includes("not allowed")) return "notAllowed";
  return "generic";
}

export async function saveAccess(formData: FormData) {
  const pageId = str(formData, "page_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("wiki_set_access", {
    p_page: pageId,
    p_view_roles: all(formData, "view_role"),
    p_view_users: all(formData, "view_user"),
    p_editor_roles: all(formData, "editor_role"),
    p_children: formData.get("children") === "on",
  });
  redirect(`/wiki/zugriff/${pageId}?${error ? `fehler=${errorCode(error.message)}` : "ok=1"}`);
}

export async function setConfidential(formData: FormData) {
  const pageId = str(formData, "page_id");
  const turnOn = str(formData, "on") === "1";
  if (formData.get("confirm") !== "on") redirect(`/wiki/zugriff/${pageId}?fehler=confirm`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("wiki_set_confidential", {
    p_page: pageId,
    p_on: turnOn,
    p_members: turnOn ? all(formData, "member") : null,
  });
  if (error) redirect(`/wiki/zugriff/${pageId}?fehler=${errorCode(error.message)}`);

  // Whoever did not put themselves on the list cannot see the area any more.
  const { data: canView } = await supabase.rpc("can_view_page", { p_page_id: pageId });
  redirect(canView === true ? `/wiki/zugriff/${pageId}?ok=1` : "/wiki/start");
}
