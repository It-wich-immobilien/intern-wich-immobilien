// Who may do what in the wiki (the database checks the same rules again).
//   direct        = changes go live immediately (admins; inside a confidential area: its members)
//   canEdit       = may edit (directly or as a suggestion)
//   manageAccess  = may change who sees / edits the page
//   vaultRoot     = id of the confidential area this page belongs to (null = not confidential)
import { createClient } from "@/lib/supabase/server";

export type WikiRights = {
  isAdmin: boolean;
  canView: boolean;
  canEdit: boolean;
  direct: boolean;
  manageAccess: boolean;
  vaultRoot: string | null;
  isVaultRoot: boolean;
};

export async function getWikiRights(pageId?: string): Promise<WikiRights> {
  const supabase = await createClient();
  if (!pageId) {
    const { data: admin } = await supabase.rpc("is_admin");
    const isAdmin = admin === true;
    return { isAdmin, canView: false, canEdit: false, direct: isAdmin, manageAccess: false, vaultRoot: null, isVaultRoot: false };
  }
  const { data } = await supabase.rpc("wiki_page_rights", { p_page: pageId });
  const r = (data ?? {}) as Record<string, unknown>;
  return {
    isAdmin: r.is_admin === true,
    canView: r.can_view === true,
    canEdit: r.can_edit === true,
    direct: r.direct === true,
    manageAccess: r.manage_access === true,
    vaultRoot: typeof r.vault_root === "string" ? r.vault_root : null,
    isVaultRoot: r.is_vault_root === true,
  };
}
