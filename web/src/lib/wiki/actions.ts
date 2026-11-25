"use server";
// Wiki: saving pages, suggestions, approvals, restoring versions.
// Admins (and members of a confidential area) change pages directly.
// Everyone else creates a change request for approval.
// The database checks every step again (row-level security + functions).
import { redirect } from "next/navigation";
import { emailNotifications } from "@/lib/notify/email";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "./slug";

export type SaveState = { status: "idle" } | { status: "error"; error: "missingTitle" | "notAllowed" | "generic" };

function str(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function parseJson(value: string) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

// Live immediately? Admins outside confidential areas, members inside them.
async function canDirectEdit(pageId: string) {
  if (!pageId) return false;
  const supabase = await createClient();
  const { data } = await supabase.rpc("can_direct_edit", { p_page: pageId });
  return data === true;
}

// One action for "new page" and "edit page" (admins: live; others: suggestion).
export async function savePage(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const mode = str(formData, "mode"); // "new" | "edit"
  const title = str(formData, "title");
  const contentMd = String(formData.get("content_md") ?? "");
  const contentJson = parseJson(String(formData.get("content_json") ?? ""));
  const pageId = str(formData, "page_id");
  const parentId = str(formData, "parent_id");
  const requestId = str(formData, "request_id"); // editing an own pending suggestion
  const baseUpdatedAt = str(formData, "base_updated_at") || null;

  if (!title) return { status: "error", error: "missingTitle" };

  const supabase = await createClient();
  const direct = await canDirectEdit(mode === "new" ? parentId : pageId);
  let target = "";

  if (direct && !requestId) {
    if (mode === "new") {
      const { data: newId, error } = await supabase.rpc("wiki_admin_create_page", {
        p_parent: parentId,
        p_slug: slugify(title),
        p_title: title,
        p_md: contentMd,
        p_json: contentJson,
      });
      if (error || !newId) return { status: "error", error: "generic" };
      const { data: page } = await supabase.from("pages").select("path").eq("id", newId).single();
      target = `/wiki/${page?.path ?? ""}`;
    } else {
      const { data: page, error } = await supabase
        .from("pages")
        .update({ title, content_md: contentMd, content_json: contentJson })
        .eq("id", pageId)
        .select("path")
        .single();
      if (error || !page) return { status: "error", error: "notAllowed" };
      target = `/wiki/${page.path}`;
    }
    redirect(target);
  }

  // Suggestion (change request)
  if (requestId) {
    const { error } = await supabase
      .from("page_change_requests")
      .update({
        title,
        content_md: contentMd,
        content_json: contentJson,
        ...(mode === "new" ? { slug: slugify(title) } : {}),
      })
      .eq("id", requestId)
      .eq("status", "pending");
    if (error) return { status: "error", error: "notAllowed" };
  } else {
    const row: Record<string, unknown> =
      mode === "new"
        ? { kind: "new", parent_id: parentId, slug: slugify(title), title, content_md: contentMd, content_json: contentJson }
        : { kind: "edit", page_id: pageId, title, content_md: contentMd, content_json: contentJson, base_updated_at: baseUpdatedAt };
    const { data: created, error } = await supabase.from("page_change_requests").insert(row).select("id").single();
    if (error || !created) return { status: "error", error: "notAllowed" };
    await emailNotifications(created.id); // admins: new suggestion
  }
  redirect("/wiki/vorschlaege?eingereicht=1");
}

// Admin: approve or reject a suggestion
export async function reviewChange(formData: FormData) {
  const id = str(formData, "request_id");
  const approve = str(formData, "decision") === "approve";
  const comment = str(formData, "comment");
  const supabase = await createClient();
  const { data: pageId } = await supabase.rpc("wiki_review_change", {
    p_id: id,
    p_approve: approve,
    p_comment: comment || null,
  });
  await emailNotifications(id); // author: approved / rejected
  if (approve && pageId) {
    const { data: page } = await supabase.from("pages").select("path").eq("id", pageId).single();
    if (page) redirect(`/wiki/${page.path}`);
  }
  redirect("/wiki/freigaben");
}

// Own suggestion: withdraw
export async function withdrawRequest(formData: FormData) {
  const supabase = await createClient();
  await supabase
    .from("page_change_requests")
    .update({ status: "withdrawn" })
    .eq("id", str(formData, "request_id"))
    .eq("status", "pending");
  redirect("/wiki/vorschlaege");
}

// Admins / members of a confidential area: restore an older version, or undo one change (= restore the version before it).
// Both create a NEW version on top, so nothing is ever lost.
export async function restoreVersion(formData: FormData) {
  const pageId = str(formData, "page_id");
  const version = Number(str(formData, "version"));
  const note = str(formData, "note");
  const back = str(formData, "back");
  const supabase = await createClient();
  const { data: path } = await supabase.rpc("wiki_restore_version", {
    p_page: pageId,
    p_version: version,
    p_note: note || null,
  });
  redirect(back || (path ? `/wiki/${path}` : `/wiki/versionen/${pageId}`));
}
