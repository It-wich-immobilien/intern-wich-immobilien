// GET  /api/notifications/unread – number of unread notifications of the logged-in person, plus the pop-ups:
//      unread, not closed, from the last 3 days (at most 4, newest first). Since 08.12.2026 (0077) the server decides
//      what pops up, so a pop-up stays after reloading until it is closed or opened.
// POST /api/notifications/unread  {id}               – mark as read (pop-up opened)
// POST /api/notifications/unread  {id, action:"close"} – close the pop-up for good (popup_closed_at)
// Nur die eigenen: dafür sorgt der Zeilenschutz der Datenbank.
import { createClient } from "@/lib/supabase/server";
import { notificationHref } from "@/lib/notify/link";

type Row = { id: string; kind: string; title: string; created_at: string; page: { path: string } | { path: string }[] | null; ticket: { key: string } | { key: string }[] | null };
const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return Response.json({ unread: 0, items: [] }, { status: 401 });
  const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  const [{ count }, recent] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase
      .from("notifications")
      .select("id, kind, title, created_at, page:pages(path), ticket:it_tickets(key)")
      .is("read_at", null)
      .is("popup_closed_at", null)
      // "Bei mir" comes as a message on the phone and as the number in the menu, not as a box over the page
      // (build package; Niclas E-Mail 13: four boxes covered the laptop page)
      .not("kind", "like", "frage%")
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(4),
  ]);
  const items = ((recent.data ?? []) as Row[]).map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    created_at: r.created_at,
    href: notificationHref(r.kind, one(r.ticket)?.key ?? null, one(r.page)?.path ?? null),
  }));
  return Response.json({ unread: count ?? 0, items }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { id, action } = (await request.json().catch(() => ({}))) as { id?: string; action?: string };
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ ok: false }, { status: 400 });
  const { error } = await supabase.rpc(action === "close" ? "notifications_popup_close" : "notifications_mark_one", { p_id: id });
  return Response.json({ ok: !error });
}
