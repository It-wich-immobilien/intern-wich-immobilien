// Turns user IDs into names (for "created by", "changed by", logs).
import { createClient } from "@/lib/supabase/server";

export async function namesFor(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter(Boolean))] as string[];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", unique);
  (data ?? []).forEach((p) => map.set(p.id, p.full_name || p.email));
  return map;
}
