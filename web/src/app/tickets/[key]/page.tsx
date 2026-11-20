// /tickets/<key> (e.g. /tickets/IT-3, /tickets/WICH-5, /tickets/AUF-2, sub-ticket /tickets/WICH-3.4) – one ticket: details, answers, screenshots,
// people involved, history + comments. Who may change what is decided by the database (ticket_rights):
// WICH/IT → admins + responsible person; AUF → responsible person + creator. Everyone involved can comment.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { addPeople, createSubticket, removePerson, setConfidential, updateTicketForm } from "@/lib/tickets/actions";
import { getPeople } from "@/lib/tickets/people";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { ticketFileUrl } from "@/lib/tickets/files";
import { isKey, nameOf, one, PRIORITIES, STATUSES, TICKET_SELECT, todayBerlin, withParents, type Person, type Ticket } from "@/lib/tickets/types";
import { PriorityBadge, StatusBadge } from "@/components/tickets/Badges";
import { CommentBox } from "@/components/tickets/CommentBox";
import { DiffText } from "@/components/tickets/DiffText";
import { Alert } from "@/components/ui/Alert";

type Comment = { id: string; body: string; created_at: string; author: Person | Person[]; acted: Person | Person[] };
type Event = { id: number; kind: string; old_value: string | null; new_value: string | null; at: string; actor: Person | Person[]; as_user: Person | Person[] };
type FileRow = { id: string; path: string; name: string; mime: string | null; created_at: string };
type Participant = { user_id: string; person: Person | Person[] };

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

  const { data: ticketRow, error: ticketError } = isKey(key)
    ? await supabase.from("it_tickets").select(TICKET_SELECT).eq("key", key).maybeSingle()
    : { data: null, error: null };
  if (ticketError) console.error(`[ticket ${key}] ${ticketError.message}`);
  const ticket = ticketRow ? (await withParents(supabase, [ticketRow as unknown as Ticket]))[0] : null;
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

  const [{ data: c }, { data: e }, { data: f }, { data: pp }, { data: rightsRow }, { data: subData }] = await Promise.all([
    supabase
      .from("it_ticket_comments")
      .select("id, body, created_at, author:profiles!it_ticket_comments_author_fkey(id, full_name, email), acted:profiles!it_ticket_comments_acted_by_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("it_ticket_events")
      .select("id, kind, old_value, new_value, at, actor:profiles!it_ticket_events_actor_fkey(id, full_name, email), as_user:profiles!it_ticket_events_as_user_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .neq("kind", "comment") // comments are shown with their full text
      .order("id"),
    supabase.from("it_ticket_files").select("id, path, name, mime, created_at").eq("ticket_id", ticket.id).order("created_at"),
    supabase
      .from("it_ticket_participants")
      .select("user_id, person:profiles!it_ticket_participants_user_id_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .order("added_at"),
    supabase.rpc("ticket_rights", { p_ticket: ticket.id, p_user: viewer.id }),
    supabase.from("it_tickets").select(TICKET_SELECT).eq("parent_id", ticket.id).order("sub_number"),
  ]);
  const subtickets = (subData ?? []) as unknown as Ticket[];
  const openSubs = subtickets.filter((x) => x.status !== "erledigt").length;
  const participants = (pp ?? []) as Participant[];
  const rights = (rightsRow ?? { manage: false, people: false, finish: false, review: false }) as {
    manage: boolean; // change status/fields
    people: boolean; // add/remove people
    finish: boolean; // may set "Erledigt" (with a supervisor: only the supervisor)
    review: boolean; // is the supervisor of this ticket
  };
  const reviewing = rights.review && ticket.status === "pruefung";
  const people = rights.manage || rights.people ? await getPeople(viewer) : [];
  const involvedIds = [ticket.reporter?.id, ticket.assignee?.id, ticket.reviewer?.id, ...participants.map((p) => p.user_id)].filter(Boolean) as string[];
  const isParticipant = participants.some((p) => p.user_id === viewer.id);
  const comments = (c ?? []) as Comment[];
  const events = (e ?? []) as Event[];
  // names for "added X", "responsible: X" in the history
  const idsInEvents = [...new Set(events.filter((x) => ["assignee", "participant_added", "participant_removed"].includes(x.kind))
    .flatMap((x) => [x.old_value, x.new_value]).filter((v): v is string => !!v && /^[0-9a-f-]{36}$/.test(v)))];
  const { data: named } = idsInEvents.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", idsInEvents)
    : { data: [] };
  const nameById = new Map(((named ?? []) as { id: string; full_name: string | null; email: string }[]).map((p) => [p.id, p.full_name || p.email]));
  const personName = (id: string | null) => (id ? nameById.get(id) ?? "–" : "–");
  const files = (f ?? []) as FileRow[];

  const admin = viewer.isAdmin && viewer.viewAdmin; // not while viewing as a non-admin
  const involved = involvedIds.includes(viewer.id);
  const backHref = !involved && !admin ? "/tickets/alle"
    : ticket.series === "AUF" ? "/aufgaben" : admin ? "/board" : ticket.series === "IT" && ticket.reporter?.id === viewer.id ? "/tickets" : "/aufgaben";
  const backLabel = backHref === "/board" ? tt.board : backHref === "/tickets" ? tt.mine : backHref === "/tickets/alle" ? t.allTickets.title : t.tasks.title;
  const today = todayBerlin();
  const fmtDay = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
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
        return tt.ev.titleChanged;
      case "assignee":
        return tt.ev.assignee.replace("{to}", personName(ev.new_value));
      case "due":
        return ev.new_value ? tt.ev.due.replace("{to}", fmtDay(ev.new_value)) : tt.ev.dueRemoved;
      case "participant_added":
        return tt.ev.added.replace("{person}", personName(ev.new_value));
      case "reviewer":
        return ev.new_value ? tt.ev.reviewer.replace("{to}", personName(ev.new_value)) : tt.ev.reviewerRemoved;
      case "file":
        return tt.ev.file.replace("{name}", ev.new_value ?? "");
      case "confidential":
        return ev.new_value === "true" ? tt.ev.confidentialOn : tt.ev.confidentialOff;
      case "subticket":
        return tt.ev.sub.replace("{key}", ev.new_value ?? "");
      case "participant_removed":
        return tt.ev.removed.replace("{person}", personName(ev.old_value));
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
        <Link href={backHref} className="text-neutral-500 hover:underline">
          ← {backLabel}
        </Link>
      </p>
      {neu && <Alert kind="success">{(ticket.series === "AUF" ? t.tasks.created : tt.sent).replace("{key}", ticket.key)}</Alert>}
      {fehler && <Alert kind="error">{fehler === "upload" ? tt.fileErrors.failed : tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}

      <section className="rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
        <p className="text-sm font-semibold text-neutral-500">
          {ticket.parent && (
            <>
              <Link href={`/tickets/${ticket.parent.key}`} className="hover:underline">
                {ticket.parent.key} {ticket.parent.title}
              </Link>
              {" / "}
            </>
          )}
          {ticket.key}
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          {ticket.confidential && (
            <span title={tt.confidential.badge} className="mr-2">
              🔒
            </span>
          )}
          {ticket.title}
        </h1>
        {ticket.confidential && <p className="mt-1 text-xs text-neutral-500">🔒 {tt.confidential.badge}</p>}
        {rights.people && (
          <form action={setConfidential} className="mt-2">
            <input type="hidden" name="id" value={ticket.id} />
            <input type="hidden" name="key" value={ticket.key} />
            <input type="hidden" name="on" value={ticket.confidential ? "0" : "1"} />
            <button type="submit" className="text-xs text-neutral-500 underline hover:text-neutral-900">
              {ticket.confidential ? tt.confidential.turnOff : `🔒 ${tt.confidential.turnOn}`}
            </button>
          </form>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
          <StatusBadge status={ticket.status} label={tt.statuses[ticket.status]} />
          <PriorityBadge priority={ticket.priority} label={tt.priorities[ticket.priority]} />
          {ticket.category && <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs">{tt.categories[ticket.category]}</span>}
          <span>
            · {ticket.series === "IT" ? tt.reportedBy : tt.createdBy} <b>{nameOf(ticket.reporter)}</b> · {fmt(ticket.created_at)}
          </span>
          {ticket.assignee && ticket.series !== "IT" && (
            <span>
              · {tt.responsible} <b>{nameOf(ticket.assignee)}</b>
            </span>
          )}
          {ticket.reviewer && (
            <span>
              · 👁 {tt.reviewer} <b>{nameOf(ticket.reviewer)}</b>
            </span>
          )}
          {ticket.due_date && (
            <span className={ticket.status !== "erledigt" && ticket.due_date < today ? "font-medium text-red-700" : ""}>
              · 📅 {tt.dueOn} {fmtDay(ticket.due_date)}
            </span>
          )}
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

      {reviewing && (
        <section className="space-y-3 rounded-lg border-2 border-brand bg-white p-4 md:p-6">
          <h2 className="font-semibold">👁 {tt.reviewTitle}</h2>
          <p className="text-sm text-neutral-600">{tt.reviewIntro.replace("{person}", nameOf(ticket.assignee))}</p>
          <div className="flex flex-wrap items-start gap-4">
            <form action={updateTicketForm}>
              <input type="hidden" name="id" value={ticket.id} />
              <input type="hidden" name="key" value={ticket.key} />
              <input type="hidden" name="status" value="erledigt" />
              <button
                type="submit"
                disabled={openSubs > 0}
                title={openSubs > 0 ? tt.errors.openSubs : undefined}
                className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50"
              >
                ✓ {tt.approve}
              </button>
            </form>
            <form action={updateTicketForm} className="min-w-64 flex-1 space-y-2">
              <input type="hidden" name="id" value={ticket.id} />
              <input type="hidden" name="key" value={ticket.key} />
              <input type="hidden" name="status" value="in_arbeit" />
              <textarea
                name="comment"
                required
                rows={2}
                placeholder={tt.returnPh}
                className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100">
                ↩ {tt.returnTo.replace("{person}", nameOf(ticket.assignee))}
              </button>
            </form>
          </div>
        </section>
      )}

      {rights.manage && !reviewing && (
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
                  disabled={s === ticket.status || (s === "erledigt" && (openSubs > 0 || !rights.finish))}
                  title={s === "erledigt" && !rights.finish ? tt.errors.reviewRequired : s === "erledigt" && openSubs > 0 ? tt.errors.openSubs : undefined}
                  className={
                    "rounded-md border px-3 py-1.5 text-sm " +
                    (s === ticket.status
                      ? "border-brand bg-brand/10 font-medium text-brand"
                      : s === "erledigt" && (openSubs > 0 || !rights.finish)
                        ? "cursor-not-allowed border-neutral-200 text-neutral-400"
                        : "border-neutral-300 hover:bg-neutral-100")
                  }
                >
                  {s === "pruefung" && ticket.reviewer ? `👁 ${tt.sendToReview}` : tt.statuses[s]}
                </button>
              </form>
            ))}
          </div>
          {ticket.reviewer && !rights.finish && ticket.status !== "erledigt" && (
            <p className="text-xs text-neutral-500">{tt.reviewHint.replace("{person}", nameOf(ticket.reviewer))}</p>
          )}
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
          {ticket.series !== "IT" && (
            <form action={updateTicketForm} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={ticket.id} />
              <input type="hidden" name="key" value={ticket.key} />
              <span className="mr-2 text-sm font-medium">{tt.responsible}</span>
              <select name="assignee" defaultValue={ticket.assignee?.id ?? ""} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm">
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.isTest ? " · Test" : ""}
                  </option>
                ))}
              </select>
              <span className="ml-2 mr-2 text-sm font-medium">{t.tasks.due}</span>
              <input type="date" name="due" defaultValue={ticket.due_date ?? ""} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm" />
              <button type="submit" className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">
                {tt.save}
              </button>
            </form>
          )}
          <form action={updateTicketForm} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={ticket.id} />
            <input type="hidden" name="key" value={ticket.key} />
            <span className="mr-2 text-sm font-medium">👁 {tt.reviewer}</span>
            <select name="reviewer" defaultValue={ticket.reviewer?.id ?? ""} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm">
              <option value="">— {t.tasks.nobody} —</option>
              {people
                .filter((p) => p.id !== ticket.assignee?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.isTest ? " · Test" : ""}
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

      {!ticket.parent && (subtickets.length > 0 || rights.manage) && (
        <section className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
          <h2 className="flex items-center gap-3 font-semibold">
            🧩 {tt.subs}
            {subtickets.length > 0 && (
              <span className="text-xs font-normal text-neutral-500">
                {subtickets.length - openSubs}/{subtickets.length} {tt.statuses.erledigt.toLowerCase()}
              </span>
            )}
          </h2>
          {openSubs > 0 && rights.manage && <p className="text-xs text-neutral-500">{tt.subsRule}</p>}
          {subtickets.length > 0 && (
            <ul className="divide-y divide-neutral-200 rounded-md border border-neutral-200">
              {subtickets.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                  <Link href={`/tickets/${x.key}`} className="min-w-0 flex-1 hover:underline">
                    <span className="mr-2 text-xs font-semibold text-neutral-500">{x.key}</span>
                    {x.confidential && <span className="mr-1">🔒</span>}
                    <span className={x.status === "erledigt" ? "text-neutral-400 line-through" : ""}>{x.title}</span>
                  </Link>
                  {x.assignee && <span className="text-xs text-neutral-500">{nameOf(x.assignee)}</span>}
                  {x.due_date && <span className="text-xs text-neutral-500">📅 {fmtDay(x.due_date)}</span>}
                  <PriorityBadge priority={x.priority} label={tt.priorities[x.priority]} />
                  <StatusBadge status={x.status} label={tt.statuses[x.status]} />
                </li>
              ))}
            </ul>
          )}
          {rights.manage && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">＋ {tt.addSub}</summary>
              <form action={createSubticket} className="mt-3 grid gap-3 md:grid-cols-2">
                <input type="hidden" name="parent" value={ticket.id} />
                <input type="hidden" name="parent_key" value={ticket.key} />
                <input name="title" required maxLength={200} placeholder={tt.fields.title} className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm md:col-span-2" />
                <textarea name="description" rows={3} placeholder={tt.fields.description} className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm md:col-span-2" />
                <label className="text-sm">
                  {t.tasks.forWhom}
                  <select name="assignee" defaultValue={ticket.series === "IT" ? "" : viewer.id} className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2">
                    {ticket.series === "IT" && <option value="">–</option>}
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.isTest ? " · Test" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  👁 {tt.reviewer}
                  <select name="reviewer" defaultValue="" className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2">
                    <option value="">— {t.tasks.nobody} —</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.isTest ? " · Test" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">
                    {t.tasks.due}
                    <input type="date" name="due" className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2" />
                  </label>
                  <label className="text-sm">
                    {tt.priority}
                    <select name="priority" defaultValue="normal" className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2">
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {tt.priorities[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="flex items-center gap-2 text-sm md:col-span-2">
                  <input type="checkbox" name="confidential" defaultChecked={ticket.confidential} disabled={ticket.confidential} className="h-4 w-4" />
                  🔒 {tt.confidential.label}
                  {ticket.confidential && <span className="text-xs text-neutral-500">({tt.confidential.inherited})</span>}
                </label>
                <div>
                  <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700">
                    {tt.createSub}
                  </button>
                </div>
              </form>
            </details>
          )}
        </section>
      )}

      <section className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
        <h2 className="font-semibold">👥 {tt.peopleTitle}</h2>
        <p className="text-xs text-neutral-500">{tt.peopleHint}</p>
        {participants.length === 0 ? (
          <p className="text-sm text-neutral-500">{tt.noPeople}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {participants.map((p) => (
              <li key={p.user_id} className="flex items-center gap-2 rounded-full bg-neutral-100 px-3 py-1 text-sm">
                {nameOf(one(p.person))}
                {(rights.people || p.user_id === viewer.id) && (
                  <form action={removePerson}>
                    <input type="hidden" name="id" value={ticket.id} />
                    <input type="hidden" name="key" value={ticket.key} />
                    <input type="hidden" name="user" value={p.user_id} />
                    <button type="submit" title={p.user_id === viewer.id ? tt.leave : tt.removePerson} className="text-neutral-500 hover:text-red-700">
                      ✕
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {rights.people && (
          <form action={addPeople} className="space-y-2 border-t border-neutral-200 pt-3">
            <input type="hidden" name="id" value={ticket.id} />
            <input type="hidden" name="key" value={ticket.key} />
            <PeopleSelect name="people" people={people} exclude={involvedIds} t={t.tasks.picker} />
            <button type="submit" className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">
              {tt.addPeople}
            </button>
          </form>
        )}
        {isParticipant && !rights.people && <p className="text-xs text-neutral-500">{tt.leaveHint}</p>}
      </section>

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
                <div className="min-w-0 flex-1">
                  <b>{who(item.event!.actor, item.event!.as_user)}</b> {eventText(item.event!)} · {fmt(item.at)}
                  {/* Title: old → new, with the changed letters/words marked */}
                  {item.event!.kind === "title" && (
                    <p className="mt-1 text-sm text-neutral-800">
                      <DiffText before={item.event!.old_value ?? ""} after={item.event!.new_value ?? ""} />
                    </p>
                  )}
                  {/* Description: what exactly changed (only for changes after the update – before, no old text was saved) */}
                  {item.event!.kind === "description" && item.event!.new_value !== "…" && (
                    <details className="mt-1">
                      <summary className="cursor-pointer underline">{tt.showChange}</summary>
                      <div className="mt-2 rounded-md border border-neutral-200 bg-white p-3 text-sm text-neutral-800">
                        <DiffText before={item.event!.old_value ?? ""} after={item.event!.new_value ?? ""} />
                      </div>
                      <p className="mt-1 text-[11px] text-neutral-400">{tt.diffLegend}</p>
                    </details>
                  )}
                </div>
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
