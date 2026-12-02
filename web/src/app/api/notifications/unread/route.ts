// GET  /api/notifications/unread?since=<Zeit> – Anzahl ungelesener Benachrichtigungen der angemeldeten Person
//      und die neuen seit <Zeit> (höchstens 5) für die Pop-ups (components/shell/NotificationToasts.tsx).
// POST /api/notifications/unread  {id} – eine Benachrichtigung als gelesen markieren (Klick auf das Pop-up).
// Nur die eigenen: dafür sorgt der Zeilenschutz der Datenbank.
import { createClient } from "@/lib/supabase/server";
import { notificationHref } from "@/lib/notify/link";

type Row = { id: string; kind: string; title: string; created_at: string; page: { path: string } | { path: string }[] | null; ticket: { key: string } | { key: string }[] | null };
const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return Response.json({ unread: 0, items: [] }, { status: 401 });
  const since = new URL(request.url).searchParams.get("since");
  const [{ count }, recent] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    since && !Number.isNaN(Date.parse(since))
      ? supabase
          .from("notifications")
          .select("id, kind, title, created_at, page:pages(path), ticket:it_tickets(key)")
          .is("read_at", null)
          .gt("created_at", new Date(since).toISOString())
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as Row[] }),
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
  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ ok: false }, { status: 400 });
  const { error } = await supabase.rpc("notifications_mark_one", { p_id: id });
  return Response.json({ ok: !error });
}
