"use server";
// Mark all own notifications as read (when the 🔔 page is opened).
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function markAllRead() {
  const supabase = await createClient();
  await supabase.rpc("notifications_mark_read");
  revalidatePath("/", "layout");
}
