"use server";
// Moving pages in the tree (admins; inside confidential areas: their members).
// wiki_move_page() checks the rights, prevents loops and keeps old addresses working.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type MoveResult = { ok: true; path: string } | { ok: false; error: "notAllowed" | "loop" | "exists" | "generic" };

function errorCode(message: string): "notAllowed" | "loop" | "exists" | "generic" {
  if (message.includes("not allowed") || message.includes("vertrauliche")) return "notAllowed";
  if (message.includes("in sich selbst")) return "loop";
  if (message.includes("schon eine Seite")) return "exists";
  return "generic";
}

// Drag & drop in the page tree
export async function movePage(pageId: string, parentId: string | null, beforeId: string | null): Promise<MoveResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("wiki_move_page", { p_page: pageId, p_parent: parentId, p_before: beforeId });
  if (error) return { ok: false, error: errorCode(error.message) };
  revalidatePath("/wiki", "layout");
  return { ok: true, path: String(data) };
}

// Form on /wiki/verschieben/<id> (also works on phones)
export async function movePageForm(formData: FormData) {
  const pageId = String(formData.get("page_id") ?? "");
  const parentId = String(formData.get("parent_id") ?? "") || null;
  const where = String(formData.get("where") ?? "end");

  const supabase = await createClient();
  let beforeId: string | null = null;
  if (where === "start") {
    const q = supabase.from("pages").select("id").neq("id", pageId).order("position").order("title").limit(1);
    const { data } = await (parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null)).maybeSingle();
    beforeId = data?.id ?? null;
  }
  const result = await movePage(pageId, parentId, beforeId);
  if (!result.ok) redirect(`/wiki/verschieben/${pageId}?fehler=${result.error}`);
  redirect(`/wiki/${result.path}`);
}
