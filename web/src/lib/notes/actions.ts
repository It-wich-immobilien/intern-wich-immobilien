"use server";
// Meine Notizen (0030): short notes only the person sees, optional reminder (bell at that time).
// Row-level security makes sure everyone only reads and changes their own notes.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// "2026-11-21T09:00" (input in Berlin time) → ISO timestamp
function berlinToIso(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const guess = new Date(`${v}:00Z`);
  const berlin = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Berlin" }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (berlin.getTime() - utc.getTime())).toISOString();
}

export async function addNote(formData: FormData) {
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  if (!body) return;
  const supabase = await createClient();
  const { error } = await supabase.from("user_notes").insert({ body, remind_at: berlinToIso(String(formData.get("remind") ?? "")) });
  if (error) console.error("[notizen] anlegen:", error.message);
  revalidatePath("/");
}

export async function toggleNote(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const done = formData.get("done") === "1";
  const supabase = await createClient();
  const { error } = await supabase.from("user_notes").update({ done_at: done ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) console.error("[notizen] abhaken:", error.message);
  revalidatePath("/");
}

export async function setReminder(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const remind = berlinToIso(String(formData.get("remind") ?? ""));
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_notes")
    .update({ remind_at: remind, reminded_at: null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("[notizen] erinnern:", error.message);
  revalidatePath("/");
}

export async function deleteNote(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("user_notes").delete().eq("id", String(formData.get("id") ?? ""));
  if (error) console.error("[notizen] löschen:", error.message);
  revalidatePath("/");
}
