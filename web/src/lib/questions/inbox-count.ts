// How many items are "bei mir" for one person (WICH-26.1, Niclas 18.12.: the number next to "Bei mir" also in the
// left menu and on the app icon). Same rule as the list on /bei-mir (withWhom), so both always show the same number.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Question } from "@/components/questions/types";
import { withWhom } from "./view";

export async function inboxCount(db: SupabaseClient, user: string): Promise<number> {
  if (!user) return 0;
  const { data, error } = await db
    .from("ticket_questions")
    .select("status, kind, asked_by, asked_to, followup_at, followup_by")
    .neq("status", "erledigt")
    .or(`asked_by.eq.${user},asked_to.eq.${user}`)
    .limit(500);
  if (error) {
    console.warn("[bei-mir] count:", error.message);
    return 0;
  }
  return (data ?? []).filter((q) => withWhom(q as unknown as Question) === user).length;
}
