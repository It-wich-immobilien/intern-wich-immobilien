// /benachrichtigungen – what happened with suggestions and IT tickets (bell in the header).
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { MarkNotificationsRead } from "@/components/MarkNotificationsRead";
import { Bell } from "lucide-react";
import { notificationHref } from "@/lib/notify/link";
import { SoundToggle } from "@/components/shell/SoundToggle";

type Row = {
  id: string;
  kind:
    | "request_new" | "request_approved" | "request_rejected" | "docsync_conflict" | "ticket_new" | "ticket_status" | "ticket_comment"
    | "task_new" | "ticket_added" | "ticket_review" | "ticket_returned" | "reviewer_removed"
    | "idea_new" | "idea_returned" | "idea_decided" | "note_reminder" | "news" | "mention"
    | "route_approve" | "route_question" | "route_implement" | "route_knowledge" | "kampagne_neu" | "morgen_check" | "frage_neu" | "frage_antwort" | "frage_rueckfrage" | "frage_info" | "frage_erinnerung" | "frage_rueckgaengig";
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
    return notificationHref(r.kind, ticket?.key ?? null, page?.path ?? null);
  };

  return (
    <div className="mx-auto max-w-3xl card p-6 md:p-8">
      <MarkNotificationsRead hasUnread={rows.some((r) => !r.read_at)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6 text-brand" aria-hidden /> {tn.title}</h1>
        {/* sound for new notifications, per browser (WICH-16.4) */}
        <SoundToggle onLabel={tn.soundOn} offLabel={tn.soundOff} withText />
      </div>
      <p className="mt-1 text-xs text-neutral-500">{tn.soundHint}</p>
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
