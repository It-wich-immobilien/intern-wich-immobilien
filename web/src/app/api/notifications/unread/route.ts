// GET /api/notifications/unread – Anzahl ungelesener Benachrichtigungen der angemeldeten Person.
// Für die Glocke: der Browser fragt alle 30 Sekunden nach (components/shell/LiveRefresh.tsx).
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return Response.json({ unread: 0 }, { status: 401 });
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null); // nur die eigenen: dafür sorgt der Zeilenschutz (wie die Glocke im Layout)
  return Response.json({ unread: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}
