// People you can give a task to or add to a ticket: all active colleagues.
// Test accounts only for admins (they exist only in wich-dev).
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/shell/viewer";

export type PersonOption = { id: string; name: string; isTest: boolean; isPlaceholder?: boolean };

export async function getPeople(viewer: Viewer): Promise<PersonOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, is_test, is_placeholder")
    .eq("is_active", true)
    .order("full_name");
  return ((data ?? []) as { id: string; full_name: string | null; email: string; is_test: boolean; is_placeholder: boolean }[])
    .filter((p) => !p.is_test || viewer.isAdmin)
    .map((p) => ({ id: p.id, name: p.full_name || p.email, isTest: p.is_test, isPlaceholder: p.is_placeholder }));
}
