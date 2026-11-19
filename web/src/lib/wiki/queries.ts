// Database reads for the wiki. The database itself decides what each person may see
// (row-level security): pages without access simply do not come back.
import { createClient } from "@/lib/supabase/server";
import type { PageListItem } from "./tree";

export async function listPages(): Promise<PageListItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pages")
    .select("id, parent_id, path, title, position, status, confidential")
    .order("position");
  return (data ?? []) as PageListItem[];
}

export type WikiPage = PageListItem & {
  content_md: string;
  updated_at: string;
  access: { role: string | null; user_id: string | null }[];
};

export async function getPageByPath(path: string): Promise<WikiPage | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pages")
    .select("id, parent_id, path, title, position, status, confidential, content_md, updated_at, access:page_access(role, user_id)")
    .eq("path", path)
    .maybeSingle();
  return (data as WikiPage | null) ?? null;
}
