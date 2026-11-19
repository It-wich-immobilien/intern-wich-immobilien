// /tickets/<key> (e.g. /tickets/IT-3, /tickets/WICH-5) – one ticket: details, answers, screenshots,
// history + comments. Admins change status/priority/text here. Reporters see their own IT tickets.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { updateTicketForm } from "@/lib/tickets/actions";
import { ticketFileUrl } from "@/lib/tickets/files";
import { isKey, nameOf, one, PRIORITIES, STATUSES, TICKET_SELECT, type Person, type Ticket } from "@/lib/tickets/types";
import { PriorityBadge, StatusBadge } from "@/components/tickets/Badges";
import { CommentBox } from "@/components/tickets/CommentBox";
import { Alert } from "@/components/ui/Alert";

type Comment = { id: string; body: string; created_at: string; author: Person | Person[]; acted: Person | Person[] };
type Event = { id: number; kind: string; old_value: string | null; new_value: string | null; at: string; actor: Person | Person[]; as_user: Person | Person[] };
type FileRow = { id: string; path: string; name: string; mime: string | null; created_at: string };

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ neu?: string; fehler?: string }>;
}) {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { key: rawKey } = await params;
  const key = decodeURIComponent(rawKey).toUpperCase();
  const { neu, fehler } = await searchParams;
  const supabase = await createClient();

  const { data: ticketRow } = isKey(key)
    ? await supabase.from("it_tickets").select(TICKET_SELECT).eq("key", key).maybeSingle()
    : { data: null };
  const ticket = ticketRow as unknown as Ticket | null;
  if (!ticket) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Alert kind="error">{tt.notFound}</Alert>
        <Link href="/tickets" className="text-sm underline">
          ← {tt.back}
        </Link>
      </div>
    );
  }

  const [{ data: c }, { data: e }, { data: f }] = await Promise.all([
    supabase
      .from("it_ticket_comments")
      .select("id, body, created_at, author:profiles!it_ticket_comments_author_fkey(id, full_name, email), acted:profiles!it_ticket_comments_acted_by_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("it_ticket_events")
      .select("id, kind, old_value, new_value, at, actor:profiles!it_ticket_events_actor_fkey(id, full_name, email), as_user:profiles!it_ticket_events_as_user_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .not("kind", "in", "(comment,file)")
      .order("id"),
    supabase.from("it_ticket_files").select("id, path, name, mime, created_at").eq("ticket_id", ticket.id).order("created_at"),
  ]);
  const comments = (c ?? []) as Comment[];
  const events = (e ?? []) as Event[];
  const files = (f ?? []) as FileRow[];

  const admin = viewer.isAdmin && viewer.viewAdmin; // not while viewing as a non-admin
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });
  const who = (p: Person | Person[], as?: Person | Person[]) => {
    const a = one(as ?? null);
    return a ? `${nameOf(one(p))} ${tt.as} ${nameOf(a)}` : nameOf(one(p));
  };
  const eventText = (ev: Event) => {
    const s = (v: string | null) => (v && v in tt.statuses ? tt.statuses[v as keyof typeof tt.statuses] : v ?? "");
    const p = (v: string | null) => (v && v in tt.priorities ? tt.priorities[v as keyof typeof tt.priorities] : v ?? "");
    switch (ev.kind) {
      case "created":
        return tt.ev.created;
      case "status":
        return tt.ev.status.replace("{from}", s(ev.old_value)).replace("{to}", s(ev.new_value));
      case "priority":
        return tt.ev.priority.replace("{from}", p(ev.old_value)).replace("{to}", p(ev.new_value));
      case "title":
        return tt.ev.title.replace("{to}", ev.new_value ?? "");
      default:
        return tt.ev.description;
    }
  };

  // Timeline: comments and changes in time order
  type Item = { at: string; comment?: Comment; event?: Event };
  const timeline: Item[] = [
    ...comments.map((x) => ({ at: x.created_at, comment: x })),
    ...events.map((x) => ({ at: x.at, event: x })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const answers = Object.entries(ticket.answers ?? {}).filter(([, v]) => v);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <p className="text-sm">
        <Link href={admin ? "/board" : "/tickets"} className="text-neutral-500 hover:underline">
          ← {admin ? tt.board : tt.mine}
        </Link>
      </p>
      {neu && <Alert kind="success">{tt.sent.replace("{key}", ticket.key)}</Alert>}
      {fehler && <Alert kind="error">{fehler === "upload" ? tt.fileErrors.failed : tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}

      <section className="rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
        <p className="text-sm font-semibold text-neutral-500">{ticket.key}</p>
        <h1 className="mt-1 text-2xl font-bold">{ticket.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
          <StatusBadge status={ticket.status} label={tt.statuses[ticket.status]} />
          <PriorityBadge priority={ticket.priority} label={tt.priorities[ticket.priority]} />
          {ticket.category && <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs">{tt.categories[ticket.category]}</span>}
          <span>
            · {ticket.series === "IT" ? tt.reportedBy : tt.createdBy} <b>{nameOf(ticket.reporter)}</b> · {fmt(ticket.created_at)}
          </span>
          {ticket.done_at && <span>· {tt.doneAt} {fmt(ticket.done_at)}</span>}
        </div>

        {answers.length > 0 && (
          <dl className="mt-5 grid gap-3 text-sm md:grid-cols-2">
            {answers.map(([k, v]) => (
              <div key={k} className="rounded-md bg-neutral-50 p-3">
                <dt className="text-xs font-medium text-neutral-500">{tt.answerLabels[k as keyof typeof tt.answerLabels] ?? k}</dt>
                <dd className="mt-1 whitespace-pre-wrap">{k === "work" ? tt.work[v as keyof typeof tt.work] ?? v : v}</dd>
              </div>
            ))}
          </dl>
        )}
        {ticket.description && <p className="mt-5 whitespace-pre-wrap text-sm">{ticket.description}</p>}

        {files.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-3">
            {files.map((x) => (
              <a key={x.id} href={ticketFileUrl(x.path)} target="_blank" rel="noreferrer" className="block rounded-md border border-neutral-200 p-1 hover:border-brand">
                {x.mime?.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ticketFileUrl(x.path)} alt={x.name} className="h-28 max-w-56 rounded object-cover" />
                ) : (
                  <span className="block px-3 py-2 text-sm">📄 {x.name}</span>
                )}
              </a>
            ))}
          </div>
        )}
      </section>

      {admin && (
        <section className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-sm font-medium">{tt.setStatus}</span>
            {STATUSES.map((s) => (
              <form key={s} action={updateTicketForm}>
                <input type="hidden" name="id" value={ticket.id} />
                <input type="hidden" name="key" value={ticket.key} />
                <input type="hidden" name="status" value={s} />
                <button
                  type="submit"
                  disabled={s === ticket.status}
                  className={
                    "rounded-md border px-3 py-1.5 text-sm " +
                    (s === ticket.status ? "border-brand bg-brand/10 font-medium text-brand" : "border-neutral-300 hover:bg-neutral-100")
                  }
                >
                  {tt.statuses[s]}
                </button>
              </form>
            ))}
          </div>
          <form action={updateTicketForm} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={ticket.id} />
            <input type="hidden" name="key" value={ticket.key} />
            <span className="mr-2 text-sm font-medium">{tt.priority}</span>
            <select name="priority" defaultValue={ticket.priority} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm">
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {tt.priorities[p]}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">
              {tt.save}
            </button>
          </form>
          <details>
            <summary className="cursor-pointer text-sm font-medium">{tt.editText}</summary>
            <form action={updateTicketForm} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={ticket.id} />
              <input type="hidden" name="key" value={ticket.key} />
              <input name="title" defaultValue={ticket.title} maxLength={200} className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm" />
              <textarea name="description" defaultValue={ticket.description} rows={5} className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm" />
              <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700">
                {tt.save}
              </button>
            </form>
          </details>
        </section>
      )}

      <section className="rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
        <h2 className="mb-4 font-semibold">{tt.history}</h2>
        <ol className="space-y-3">
          {timeline.map((item, i) =>
            item.comment ? (
              <li key={`c${i}`} className="rounded-md border border-neutral-200 p-3">
                <p className="text-xs text-neutral-500">
                  <b className="text-neutral-800">{item.comment.acted && one(item.comment.acted) ? `${nameOf(one(item.comment.acted))} ${tt.as} ${nameOf(one(item.comment.author))}` : nameOf(one(item.comment.author))}</b> · {fmt(item.at)}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{item.comment.body}</p>
              </li>
            ) : (
              <li key={`e${i}`} className="flex gap-2 px-1 text-xs text-neutral-500">
                <span aria-hidden>•</span>
                <span>
                  <b>{who(item.event!.actor, item.event!.as_user)}</b> {eventText(item.event!)} · {fmt(item.at)}
                </span>
              </li>
            ),
          )}
        </ol>
        <div className="mt-5 border-t border-neutral-200 pt-4">
          <CommentBox ticketId={ticket.id} t={tt} />
        </div>
      </section>
    </div>
  );
}
