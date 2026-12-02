// /benachrichtigungen – what happened with suggestions and IT tickets (bell in the header).
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { MarkNotificationsRead } from "@/components/MarkNotificationsRead";
import { Bell } from "lucide-react";

type Row = {
  id: string;
  kind:
    | "request_new" | "request_approved" | "request_rejected" | "docsync_conflict" | "ticket_new" | "ticket_status" | "ticket_comment"
    | "task_new" | "ticket_added" | "ticket_review" | "ticket_returned" | "reviewer_removed"
    | "idea_new" | "idea_returned" | "idea_decided" | "note_reminder" | "news" | "mention"
    | "route_approve" | "route_question" | "route_implement" | "route_knowledge";
  title: string;
  created_at: string;
  read_at: string | null;
  page: { path: string } | { path: string }[] | null;
  ticket: { key: string } | { key: string }[] | null;
};

export default async function NotificationsPage() {
  const { t, locale } = await getMessages();
  const tn = t.notifications;
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, title, created_at, read_at, page:pages(path), ticket:it_tickets(key)")
    .order("created_at", { ascending: false })
    .limit(50);
  const rows = (data ?? []) as Row[];
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

  const linkFor = (r: Row) => {
    const page = Array.isArray(r.page) ? r.page[0] : r.page;
    const ticket = Array.isArray(r.ticket) ? r.ticket[0] : r.ticket;
    // KI-Team (route_*, WICH-7.3/7.4) öffnet ebenfalls das Ticket
    if (r.kind.startsWith("ticket_") || r.kind.startsWith("idea_") || r.kind.startsWith("route_") || r.kind === "task_new" || r.kind === "reviewer_removed" || r.kind === "mention") return ticket ? `/tickets/${ticket.key}` : "/tickets";
    if (r.kind === "note_reminder") return "/#notizen";
    if (r.kind === "news") return page ? `/wiki/${page.path}` : "/wiki";
    if (r.kind === "request_new" || r.kind === "docsync_conflict") return "/wiki/freigaben";
    if (r.kind === "request_approved" && page) return `/wiki/${page.path}`;
    return "/wiki/vorschlaege";
  };

  return (
    <div className="mx-auto max-w-3xl card p-6 md:p-8">
      <MarkNotificationsRead hasUnread={rows.some((r) => !r.read_at)} />
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6 text-brand" aria-hidden /> {tn.title}</h1>
      {rows.length === 0 ? (
        <p className="mt-6 text-neutral-600">{tn.empty}</p>
      ) : (
        <ul className="mt-6 divide-y divide-neutral-200">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-3 py-3">
              <span
                aria-hidden
                className={"mt-2 h-2 w-2 shrink-0 rounded-full " + (r.read_at ? "bg-transparent" : "bg-red-600")}
              />
              <div className="min-w-0 flex-1">
                <Link href={linkFor(r)} className="font-medium text-neutral-900 hover:underline">
                  {tn.kinds[r.kind]}: „{r.title}“
                </Link>
                <p className="text-xs text-neutral-500">
                  {fmt(r.created_at)}
                  {!r.read_at && <span className="ml-2 font-semibold text-red-700">{tn.new}</span>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
