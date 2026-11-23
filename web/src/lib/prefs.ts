// Personal settings (table user_prefs, migration 0034) – the same on every device and after every refresh.
// Before the database knows a setting, the cookie from the browser is used.
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { VIEW_COOKIE } from "@/lib/tickets/cards";

export type TasksView = "liste" | "board";

export async function getTasksView(): Promise<TasksView> {
  const supabase = await createClient();
  const { data } = await supabase.from("user_prefs").select("tasks_view").maybeSingle();
  if (data?.tasks_view === "board" || data?.tasks_view === "liste") return data.tasks_view;
  return (await cookies()).get(VIEW_COOKIE)?.value === "board" ? "board" : "liste";
}
