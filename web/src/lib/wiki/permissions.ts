// Who may do what in the wiki (the database checks the same rules again).
import { createClient } from "@/lib/supabase/server";

export async function getWikiRights(pageId?: string) {
  const supabase = await createClient();
  const [{ data: admin }, edit] = await Promise.all([
    supabase.rpc("is_admin"),
    pageId ? supabase.rpc("can_edit_page", { p_page_id: pageId }) : Promise.resolve({ data: false }),
  ]);
  return { isAdmin: admin === true, canEdit: edit.data === true };
}
