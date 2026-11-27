"use server";
// „Status abrufen“ auf der Seite KI-Agenten (WICH-6.7): ein frisches Stand-up, nur Admins mit Authenticator,
// höchstens alle 2 Minuten. Das automatische Stand-up um 9:00 bleibt davon unberührt.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";
import { getLocale } from "@/i18n/server";
import { createStandup } from "@/lib/ai/standup";

export async function refreshStandup(): Promise<{ ok: true } | { ok: false; error: "notAllowed" | "tooSoon" | "failed" }> {
  const supabase = await createClient();
  const { error: denied } = await supabase.rpc("require_admin_aal2");
  const { data: auth } = await supabase.auth.getClaims();
  const me = auth?.claims?.sub;
  if (denied || !me) return { ok: false, error: "notAllowed" };

  const { data: recent } = await serviceClient()
    .from("ai_standups")
    .select("id")
    .eq("kind", "manual")
    .gte("created_at", new Date(Date.now() - 2 * 60000).toISOString())
    .limit(1);
  if (recent?.length) return { ok: false, error: "tooSoon" };

  try {
    await createStandup({ kind: "manual", lang: await getLocale(), createdBy: me });
  } catch (e) {
    console.error("[Stand-up]", e instanceof Error ? e.message : e);
    return { ok: false, error: "failed" };
  }
  revalidatePath("/ki-agenten");
  return { ok: true };
}
