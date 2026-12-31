// /tickets/<key> (e.g. /tickets/IT-3, /tickets/WICH-5, /tickets/AUF-2, sub-ticket /tickets/WICH-3.4) – one ticket: details, answers, screenshots,
// people involved, history + comments. Who may change what is decided by the database (ticket_rights):
// WICH/IT → admins + responsible person; AUF → responsible person + creator. Everyone involved can comment.
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import type { Messages } from "@/i18n/config";
import { SubtaskBulk } from "@/components/tickets/SubtaskBulk";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { addPeople, createSubticketResult, deleteTicketForm, ideaStatusForm, ideaToTicketForm, moveToBugForm, removePerson, setConfidential, updateTicketForm, deleteCommentForm } from "@/lib/tickets/actions";
import { ideaState } from "@/lib/tickets/types";
import { isSupport } from "@/lib/tickets/types";
import { FilesForm, FormFiles } from "@/components/tickets/FilesForm";
import { getPeople } from "@/lib/tickets/people";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { ticketFileUrl } from "@/lib/tickets/files";
import { isKey, nameOf, one, PRIORITIES, STATUSES, TICKET_SELECT, todayBerlin, withParents, type Person, type Ticket } from "@/lib/tickets/types";
import { PriorityBadge, TicketStatusBadge } from "@/components/tickets/Badges";
import { CommentBox } from "@/components/tickets/CommentBox";
import { DiffText } from "@/components/tickets/DiffText";
import { Alert } from "@/components/ui/Alert";
import { HoldToConfirm } from "@/components/ui/motion/HoldToConfirm";
import { LAST_LIST_COOKIE } from "@/lib/shell/lastList";
import { RouteBox } from "@/components/ki-team/RouteBox";
import { AntonPunkte } from "@/components/ki-team/AntonPunkte";
import { TicketQuestions } from "@/components/questions/TicketQuestions";
import { Checklist, type CheckRow } from "@/components/tickets/Checklist";
import { TextActions } from "@/components/ui/TextActions";
import { agentName } from "@/lib/ki-team/route";
import { agentLabel } from "@/lib/ai/agents";
import { ArrowLeft, ArrowRight, Bug, Check, ChevronRight, Eye, FileText, Wrench, GitCommitHorizontal, Lightbulb, ListTree, Lock, MessagesSquare, Paperclip, Pencil, Plus, Trash2, Undo2, Users, X, Languages } from "lucide-react";

import { GermanHint } from "@/components/ui/GermanHint";
type Comment = { id: string; body: string; created_at: string; author: Person | Person[]; acted: Person | Person[]; deleted_at: string | null; deleted: Person | Person[] };
type Event = { id: number; kind: string; old_value: string | null; new_value: string | null; at: string; actor: Person | Person[]; as_user: Person | Person[] };
type FileRow = { id: string; path: string; name: string; mime: string | null; created_at: string; comment_id: string | null };
type Participant = { user_id: string; person: Person | Person[] };
type Commit = { id: string; ticket_id: string; sha: string; message: string; author: string | null; url: string | null; repo: string | null; branch: string | null; committed_at: string | null; created_at: string; fromKey?: string };

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ neu?: string; fehler?: string; verschoben?: string; frage?: string; frageFehler?: string; kauf?: string }>;
}) {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { key: rawKey } = await params;
  const key = decodeURIComponent(rawKey).toUpperCase();
  const { neu, fehler, verschoben, frage, frageFehler, kauf } = await searchParams;
  const supabase = await createClient();

  const { data: ticketRow, error: ticketError } = isKey(key)
    ? await supabase.from("it_tickets").select(TICKET_SELECT).eq("key", key).maybeSingle()
    : { data: null, error: null };
  if (ticketError) console.error(`[ticket ${key}] ${ticketError.message}`);
  const ticket = ticketRow ? (await withParents(supabase, [ticketRow as unknown as Ticket]))[0] : null;
  if (!ticket && isKey(key)) {
    // moved to BUG (0045): the old number leads to the ticket
    const { data: moved } = await supabase.from("it_tickets").select("key").eq("old_key", key).maybeSingle();
    if (moved) redirect(`/tickets/${(moved as { key: string }).key}`);
  }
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

  const [{ data: c }, { data: e }, { data: f }, { data: pp }, { data: rightsRow }, { data: subData }, { data: cm }] = await Promise.all([
    supabase
      .from("it_ticket_comments")
      .select("id, body, created_at, deleted_at, author:profiles!it_ticket_comments_author_fkey(id, full_name, email), acted:profiles!it_ticket_comments_acted_by_fkey(id, full_name, email), deleted:profiles!it_ticket_comments_deleted_by_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("it_ticket_events")
      .select("id, kind, old_value, new_value, at, actor:profiles!it_ticket_events_actor_fkey(id, full_name, email), as_user:profiles!it_ticket_events_as_user_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .neq("kind", "comment") // comments are shown with their full text
      .order("id"),
    supabase.from("it_ticket_files").select("id, path, name, mime, created_at, comment_id").eq("ticket_id", ticket.id).order("created_at"),
    supabase
      .from("it_ticket_participants")
      .select("user_id, person:profiles!it_ticket_participants_user_id_fkey(id, full_name, email)")
      .eq("ticket_id", ticket.id)
      .order("added_at"),
    supabase.rpc("ticket_rights", { p_ticket: ticket.id, p_user: viewer.id }),
    supabase.from("it_tickets").select(TICKET_SELECT).eq("parent_id", ticket.id).order("sub_number"),
    // commits from GitHub that name this ticket (migration 0031, /api/github)
    supabase.from("it_ticket_commits").select("id, ticket_id, sha, message, author, url, repo, branch, committed_at, created_at").eq("ticket_id", ticket.id),
  ]);
  const subtickets = (subData ?? []) as unknown as Ticket[];
  // Parent ticket: also show the commits of its sub-tickets, marked "aus WICH-3.4" (each commit only once)
  const ownCommits = (cm ?? []) as Commit[];
  const subCommits: Commit[] = [];
  if (subtickets.length) {
    const keyById = new Map(subtickets.map((x) => [x.id, x.key]));
    const { data: sc } = await supabase
      .from("it_ticket_commits")
      .select("id, ticket_id, sha, message, author, url, repo, branch, committed_at, created_at")
      .in("ticket_id", subtickets.map((x) => x.id));
    const seen = new Set(ownCommits.map((x) => x.sha));
    for (const x of (sc ?? []) as Commit[]) {
      if (seen.has(x.sha)) continue;
      seen.add(x.sha);
      subCommits.push({ ...x, fromKey: keyById.get(x.ticket_id) });
    }
  }
  const commits = [...ownCommits, ...subCommits];
  const openSubs = subtickets.filter((x) => x.status !== "erledigt").length;
  const participants = (pp ?? []) as Participant[];
  const rights = (rightsRow ?? { manage: false, people: false, finish: false, review: false }) as {
    manage: boolean; // change status/fields
    people: boolean; // add/remove people
    finish: boolean; // may set "Erledigt" (with a supervisor: only the supervisor)
    review: boolean; // is the supervisor of this ticket
  };
  // Marketing-Aufgabe auf dem Weg (WICH-7.3): Status, Prüfung und Freigabe laufen über den Kasten „Weg der Aufgabe“
  const isRoute = Boolean(ticket.route_step);
  // WICH-26.2 (Niclas 26.12.): a ticket with an open task in "Bei mir" – day, status and reviewer only through the task
  // (the database refuses other changes: 0124 it_tickets_task_lock)
  const { data: taskRow } = await supabase.from("ticket_questions").select("id, status")
    .eq("ticket_id", ticket.id).eq("kind", "aufgabe").neq("status", "erledigt").limit(1).maybeSingle();
  const isTask = Boolean(taskRow);
  const taskHref = taskRow ? `/bei-mir?f=${(taskRow as { id: string }).id}` : "/bei-mir";
  const reviewing = rights.review && ticket.status === "pruefung" && !isRoute && !isTask;
  // review checklist (WICH-28)
  const [{ data: checkRows }, { data: lockRow }] = await Promise.all([
    supabase.from("it_ticket_checks").select("id, pos, tun, wo, erscheint, result, note").eq("ticket_id", ticket.id).order("pos"),
    // locked from "Erledigt" until the ticket is back in "Zur Prüfung" (0111)
    supabase.from("it_tickets").select("checks_locked").eq("id", ticket.id).maybeSingle(),
  ]);
  const checksLocked = Boolean((lockRow as { checks_locked?: boolean } | null)?.checks_locked);
  const checks = (checkRows ?? []) as CheckRow[];
  const failedChecks = checks.filter((c) => c.result === "nicht_ok");
  // WICH-28 (0110): with a checklist, "Abnehmen" only when every point is "Passt", "Zurückschicken" only with a "Passt nicht"
  const allOk = checks.length === 0 || checks.every((c) => c.result === "ok");
  const canReturn = checks.length === 0 || failedChecks.length > 0;
  // Ideas: own steps; the creator decides. Links idea ↔ ticket made from it.
  const isIdea = ticket.series === "IDEE";
  const idea = isIdea ? ideaState(ticket) : null;
  const isCreator = ticket.reporter?.id === viewer.id;
  const [{ data: madeTicket }, { data: sourceIdea }] = await Promise.all([
    isIdea ? supabase.from("it_tickets").select("key").eq("from_idea", ticket.id).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    ticket.from_idea ? supabase.from("it_tickets").select("key").eq("id", ticket.from_idea).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const madeKey = (madeTicket as { key: string } | null)?.key ?? null;
  const ideaKey = (sourceIdea as { key: string } | null)?.key ?? null;
  const people = rights.manage || rights.people ? await getPeople(viewer) : [];
  // @-Erwähnungen im Kommentar: alle aktiven Kolleg:innen (0037)
  const mentionPeople = (people.length ? people : await getPeople(viewer)).map((p) => ({ id: p.id, name: p.name }));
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
  const allFiles = (f ?? []) as FileRow[];
  const files = allFiles.filter((x) => !x.comment_id); // ticket attachments; files of a comment show in the comment (0048)
  const filesOf = (commentId: string) => allFiles.filter((x) => x.comment_id === commentId);

  const admin = viewer.isAdmin && viewer.viewAdmin; // not while viewing as a non-admin
  const involved = involvedIds.includes(viewer.id);
  // "Back": to the list the person came from (remembered by RememberList, incl. tab and filters).
  // Without it (e.g. link from an e-mail): a sensible list for this ticket.
  const fallbackBack = !involved && !admin ? "/tickets/alle"
    : ticket.series === "AUF" ? "/aufgaben" : admin ? "/board" : isSupport(ticket.series) && ticket.reporter?.id === viewer.id ? "/tickets" : "/aufgaben";
  let remembered = "";
  try {
    remembered = decodeURIComponent((await cookies()).get(LAST_LIST_COOKIE)?.value ?? "");
  } catch {
    remembered = "";
  }
  const rememberedPath = remembered.split("?")[0];
  const backHref = ["/", "/aufgaben", "/tickets/alle", "/board", "/tickets"].includes(rememberedPath) && !remembered.startsWith("//")
    ? remembered
    : fallbackBack;
  const backPath = backHref.split("?")[0];
  const backLabel =
    backPath === "/board" ? tt.board
    : backPath === "/tickets" ? tt.mine
    : backPath === "/tickets/alle" ? t.allTickets.title
    : backPath === "/" ? t.shell.nav.today
    : t.tasks.title;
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
    const s = (v: string | null) =>
      v && ticket.series === "IDEE" && v in tt.ideaStates
        ? tt.ideaStates[v as keyof typeof tt.ideaStates]
        : v && v in tt.statuses
          ? tt.statuses[v as keyof typeof tt.statuses]
          : v ?? "";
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
      case "converted":
        return t.ideas.ev.converted.replace("{key}", ev.new_value ?? "");
      case "deleted":
        return t.ideas.ev.deleted;
      case "restored":
        return t.ideas.ev.restored;
      case "solution":
        return ev.new_value ? tt.ev.solution : tt.ev.solutionRemoved;
      // Weg einer Aufgabe (WICH-7.3, 0049)
      case "route_step":
        return tt.ev.routeStep.replace("{to}", ev.new_value && ev.new_value in t.route.steps ? t.route.steps[ev.new_value as keyof typeof t.route.steps] : ev.new_value ?? "");
      case "route_version":
        return tt.ev.routeVersion.replace("{nr}", ev.new_value ?? "");
      case "route_check":
        return tt.ev.routeCheck.replace("{result}", ev.new_value === "frei" ? t.route.free : t.route.notFree);
      case "route_change":
        return tt.ev.routeChange.replace("{text}", ev.new_value ?? "");
      case "route_message": {
        const [msg, ...rest] = (ev.new_value ?? "").split(": ");
        const label = msg in t.route.messages ? t.route.messages[msg as keyof typeof t.route.messages] : msg;
        return tt.ev.routeMessage.replace("{text}", rest.length ? `${label}: ${rest.join(": ")}` : label);
      }
      case "route_answer":
        return tt.ev.routeAnswer.replace("{text}", ev.new_value ?? "");
      case "comment_deleted":
        return tt.ev.commentDeleted;
      case "route_approver":
        return tt.ev.routeApprover.replace("{person}", personName(ev.new_value));
      default:
        return tt.ev.description;
    }
  };

  // Timeline: comments and changes in time order
  type Item = { at: string; comment?: Comment; event?: Event; commit?: Commit };
  const timeline: Item[] = [
    ...comments.map((x) => ({ at: x.created_at, comment: x })),
    ...events.map((x) => ({ at: x.at, event: x })),
    ...commits.map((x) => ({ at: x.committed_at ?? x.created_at, commit: x })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const answers = Object.entries(ticket.answers ?? {}).filter(([, v]) => v);

  const canFinish = rights.finish && openSubs === 0;
  const statusLabel = (st: (typeof STATUSES)[number]) => (st === "pruefung" && ticket.reviewer ? tt.sendToReview : tt.statuses[st]);
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2 py-2 text-sm">
      <span className="pt-0.5 text-neutral-500">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {backLabel}
      </Link>
      {neu && <Alert kind="success">{(ticket.series === "AUF" ? t.tasks.created : tt.sent).replace("{key}", ticket.key)}</Alert>}
      {verschoben && ticket.old_key && <Alert kind="success">{tt.bug.moved.replace("{old}", ticket.old_key).replace("{key}", ticket.key)}</Alert>}
      {fehler && <Alert kind="error">{fehler === "upload" ? tt.fileErrors.failed : tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}

      {/* Header: breadcrumb, title, badges */}
      <header>
        <p className="flex flex-wrap items-center gap-1 text-sm font-medium text-neutral-500">
          {ticket.parent && (
            <>
              <Link href={`/tickets/${ticket.parent.key}`} className="hover:text-neutral-900 hover:underline">
                {ticket.parent.key} {ticket.parent.title}
              </Link>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </>
          )}
          <span className="text-neutral-700">{ticket.key}</span>
        </p>
        <h1 className="mt-1 flex items-start gap-2 text-2xl font-bold md:text-3xl">
          {ticket.confidential && <Lock className="mt-1.5 h-6 w-6 shrink-0 text-neutral-500" aria-label={tt.confidential.badge} />}
          <span>{ticket.title}</span>
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <TicketStatusBadge ticket={ticket} tt={tt} />
          <PriorityBadge priority={ticket.priority} label={tt.priorities[ticket.priority]} />
          {ticket.category && <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs">{tt.categories[ticket.category]}</span>}
          {ticket.confidential && <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs">{tt.confidential.badge}</span>}
          {madeKey && (
            <Link href={`/tickets/${madeKey}`} className="inline-flex items-center gap-1 rounded bg-green-50 px-2 py-0.5 text-xs font-medium text-green-800 hover:underline">
              <ArrowRight className="h-3 w-3" aria-hidden /> {t.ideas.becameTicket.replace("{key}", madeKey)}
            </Link>
          )}
          {ideaKey && (
            <Link href={`/tickets/${ideaKey}`} className="inline-flex items-center gap-1 rounded bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-800 hover:underline">
              <Lightbulb className="h-3 w-3" aria-hidden /> {t.ideas.fromIdea.replace("{key}", ideaKey)}
            </Link>
          )}
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* ---------- left: content, sub-tickets, history ---------- */}
        <div className="min-w-0 space-y-5">
          {locale !== "de" && (
            <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <Languages className="h-4 w-4 shrink-0" aria-hidden /> {t.translation.ticketsGerman} <b>{t.translation.binding}</b>
            </p>
          )}
          {isRoute && <RouteBox ticketId={ticket.id} viewer={viewer} />}
          {/* Anton's ad review: feedback per ad for admins (0064) */}
          {admin && ticket.team_task === 9 && <AntonPunkte ticketId={ticket.id} ticketKey={ticket.key} />}
          {/* Lösung (WICH-6.4): für alle sichtbar, die das Ticket sehen – so sieht auch die meldende Person, was geholfen hat */}
          {isSupport(ticket.series) && ticket.solution && (
            <section className="card space-y-2 border-green-200 bg-green-50/40 p-4 md:p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Wrench className="h-5 w-5 text-green-700" aria-hidden /> {tt.solutionTitle}
              </h2>
              {ticket.cause && (
                <p className="text-sm">
                  <span className="font-medium">{tt.causeLabel}:</span> <span className="whitespace-pre-wrap">{ticket.cause}</span>
                </p>
              )}
              <p className="text-sm">
                <span className="font-medium">{tt.solutionLabel}:</span> <span className="whitespace-pre-wrap">{ticket.solution}</span>
              </p>
            </section>
          )}
          {ticket.series !== "IDEE" && !isRoute && (
            <Checklist
              ticketId={ticket.id}
              ticketKey={ticket.key}
              checks={checks}
              reviewing={reviewing}
              canEdit={(rights.manage || rights.review) && !checksLocked}
              locked={checksLocked}
              confidential={ticket.confidential}
              status={ticket.status}
              locale={locale}
              textLabels={t.textActions}
              t={tt.checks}
            />
          )}
          {reviewing && (
            <section className="card space-y-3 border-2 border-brand p-4 md:p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Eye className="h-5 w-5 text-brand" aria-hidden /> {tt.reviewTitle}
              </h2>
              <p className="text-sm text-neutral-600">{tt.reviewIntro.replace("{person}", nameOf(ticket.assignee))}</p>
              <div className="flex flex-wrap items-start gap-4">
                <form action={updateTicketForm}>
                  <input type="hidden" name="id" value={ticket.id} />
                  <input type="hidden" name="key" value={ticket.key} />
                  <input type="hidden" name="status" value="erledigt" />
                  {isSupport(ticket.series) && <SolutionFields ticket={ticket} tt={tt} />}
                  <button
                    type="submit"
                    disabled={openSubs > 0 || !allOk}
                    title={openSubs > 0 ? tt.errors.openSubs : !allOk ? tt.checks.approveLocked : undefined}
                    className="btn bg-green-700 text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" aria-hidden /> {tt.approve}
                  </button>
                  {!allOk && <p className="mt-2 max-w-64 text-xs text-neutral-600">{tt.checks.approveLocked}</p>}
                </form>
                {canReturn && (
                <form action={updateTicketForm} className="min-w-64 flex-1 space-y-2">
                  <input type="hidden" name="id" value={ticket.id} />
                  <input type="hidden" name="key" value={ticket.key} />
                  <input type="hidden" name="status" value="in_arbeit" />
                  <textarea
                    name="comment"
                    required
                    rows={failedChecks.length ? Math.min(6, failedChecks.length + 1) : 2}
                    placeholder={tt.returnPh}
                    defaultValue={failedChecks.length ? `${tt.checks.returnPrefill}\n${failedChecks.map((c) => `${c.pos}. ${c.tun}${c.note ? ` – ${c.note}` : ""}`).join("\n")}` : undefined}
                    className="field block w-full"
                  />
                  <GermanHint />
                  <button type="submit" className="btn btn-secondary">
                    <Undo2 className="h-4 w-4" aria-hidden /> {tt.returnTo.replace("{person}", nameOf(ticket.assignee))}
                  </button>
                </form>
                )}
              </div>
            </section>
          )}

          <section className="card p-4 md:p-6">
            <h2 className="label-sm">{tt.fields.description}</h2>
            {answers.length > 0 && (
              <dl className="mt-3 grid gap-3 text-sm md:grid-cols-2">
                {answers.map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-neutral-50 p-3">
                    <dt className="text-xs font-medium text-neutral-500">{tt.answerLabels[k as keyof typeof tt.answerLabels] ?? tt.bug.answerLabels[k as keyof typeof tt.bug.answerLabels] ?? k}</dt>
                    <dd className={"mt-1 whitespace-pre-wrap" + (k === "browser" ? " break-all font-mono text-xs" : "")}>
                      {k === "work" ? tt.work[v as keyof typeof tt.work] ?? v : k === "severity" ? tt.bug.severities[v as keyof typeof tt.bug.severities] ?? v : v}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {ticket.description ? (
              <>
                <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed">{ticket.description}</p>
                <TextActions text={ticket.description} target={locale === "en" ? "en" : "de"} labels={t.textActions} />
              </>
            ) : (
              answers.length === 0 && <p className="mt-3 text-sm text-neutral-400">–</p>
            )}
            {files.length > 0 && (
              <div className="mt-5">
                <p className="label-sm mb-2 flex items-center gap-1">
                  <Paperclip className="h-3.5 w-3.5" aria-hidden /> {tt.attachments}
                </p>
                <FileList files={files} />
              </div>
            )}
            {rights.manage && !reviewing && (
              <details className="mt-5 border-t border-neutral-200 pt-3">
                <summary className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-neutral-600 hover:text-neutral-900">
                  <Pencil className="h-4 w-4" aria-hidden /> {tt.editText}
                </summary>
                <form action={updateTicketForm} className="mt-3 space-y-3">
                  <input type="hidden" name="id" value={ticket.id} />
                  <input type="hidden" name="key" value={ticket.key} />
                  <input name="title" defaultValue={ticket.title} maxLength={200} className="field block w-full" />
                  <textarea name="description" defaultValue={ticket.description} rows={6} className="field block w-full" />
                  <GermanHint />
                  <button type="submit" className="btn btn-primary">
                    {tt.save}
                  </button>
                </form>
              </details>
            )}
          </section>

          {!ticket.parent && !isIdea && (subtickets.length > 0 || rights.manage) && (
            <section className="card space-y-3 p-4 md:p-6">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="flex items-center gap-2 font-semibold">
                  <ListTree className="h-5 w-5 text-neutral-500" aria-hidden /> {tt.subs}
                </h2>
                {subtickets.length > 0 && (
                  <span className="flex items-center gap-2 text-xs text-neutral-500">
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-neutral-200">
                      <span className="block h-full bg-brand" style={{ width: `${((subtickets.length - openSubs) / subtickets.length) * 100}%` }} />
                    </span>
                    {subtickets.length - openSubs}/{subtickets.length} {tt.statuses.erledigt.toLowerCase()}
                  </span>
                )}
              </div>
              {openSubs > 0 && rights.manage && <p className="text-xs text-neutral-500">{tt.subsRule}</p>}
              {/* Alle Unteraufgaben erledigt → Hauptticket zur Prüfung geben (ein Klick) */}
              {rights.manage && !isRoute && !isTask && subtickets.length > 0 && openSubs === 0 && ["neu", "in_arbeit", "wartet"].includes(ticket.status) && (
                <form action={updateTicketForm} className="flex flex-wrap items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm">
                  <input type="hidden" name="id" value={ticket.id} />
                  <input type="hidden" name="key" value={ticket.key} />
                  <input type="hidden" name="status" value="pruefung" />
                  <span className="flex-1 text-green-900">{tt.allSubsDone}</span>
                  <button type="submit" className="btn btn-primary px-3 py-1 text-sm">
                    {tt.toReview}
                  </button>
                </form>
              )}
              {subtickets.length > 0 && (
                // Mehrfachauswahl: mehrere Unteraufgaben auf einmal ändern (Status, Verantwortlich, Prüfer:in, Fälligkeit)
                <SubtaskBulk
                  canEdit={rights.manage}
                  people={people.map((p) => ({ id: p.id, name: p.isTest ? `${p.name} · Test` : p.name }))}
                  t={tt.bulk}
                  statuses={tt.statuses}
                  rows={subtickets.map((x) => ({
                    id: x.id,
                    key: x.key,
                    content: (
                      <>
                        <Link href={`/tickets/${x.key}`} className="min-w-0 flex-1 hover:underline">
                          <span className="mr-2 text-xs font-semibold text-neutral-500">{x.key}</span>
                          {x.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 text-neutral-500" aria-hidden />}
                          <span className={x.status === "erledigt" ? "text-neutral-400 line-through" : ""}>{x.title}</span>
                        </Link>
                        {x.assignee && <span className="text-xs text-neutral-500">{nameOf(x.assignee)}</span>}
                        {x.reviewer && (
                          <span className="text-xs text-neutral-500">
                            {tt.reviewer}: {nameOf(x.reviewer)}
                          </span>
                        )}
                        {x.due_date && <span className="text-xs text-neutral-500">{fmtDay(x.due_date)}</span>}
                        <PriorityBadge priority={x.priority} label={tt.priorities[x.priority]} />
                        <TicketStatusBadge ticket={x} tt={tt} />
                      </>
                    ),
                  }))}
                />
              )}
              {rights.manage && (
                <details>
                  <summary className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-brand">
                    <Plus className="h-4 w-4" aria-hidden /> {tt.addSub}
                  </summary>
                  <FilesForm action={createSubticketResult} next={`/tickets/${ticket.key}`} errorPath={`/tickets/${ticket.key}`} className="mt-3 grid gap-3 md:grid-cols-2">
                    <input type="hidden" name="parent" value={ticket.id} />
                    <input type="hidden" name="parent_key" value={ticket.key} />
                    <input name="title" required maxLength={200} placeholder={tt.fields.title} className="field md:col-span-2" />
                    <textarea name="description" rows={3} placeholder={tt.fields.description} className="field md:col-span-2" />
                    <GermanHint className="md:col-span-2" />
                    <label className="text-sm">
                      {t.tasks.forWhom}
                      <select name="assignee" defaultValue={isSupport(ticket.series) ? "" : viewer.id} className="field mt-1 block w-full">
                        {isSupport(ticket.series) && <option value="">–</option>}
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.isTest ? " · Test" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm">
                      {tt.reviewer}
                      <select name="reviewer" defaultValue="" className="field mt-1 block w-full">
                        <option value="">— {t.tasks.nobody} —</option>
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.isTest ? " · Test" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm">
                      {t.tasks.due}
                      <input type="date" name="due" className="field mt-1 block w-full" />
                    </label>
                    <label className="text-sm">
                      {tt.priority}
                      <select name="priority" defaultValue="normal" className="field mt-1 block w-full">
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {tt.priorities[p]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-sm md:col-span-2">
                      <input type="checkbox" name="confidential" defaultChecked={ticket.confidential} disabled={ticket.confidential} className="h-4 w-4" />
                      <Lock className="h-4 w-4 text-neutral-500" aria-hidden /> {tt.confidential.label}
                      {ticket.confidential && <span className="text-xs text-neutral-500">({tt.confidential.inherited})</span>}
                    </label>
                    <FormFiles t={tt.files} errors={tt.fileErrors} className="md:col-span-2" />
                    <div>
                      <button type="submit" className="btn btn-primary">
                        {tt.createSub}
                      </button>
                    </div>
                  </FilesForm>
                </details>
              )}
            </section>
          )}

          {/* questions between management and IT & KI, always on a ticket (WICH-26.1) */}
          <TicketQuestions ticketId={ticket.id} ticketKey={ticket.key} viewer={viewer} t={t.questions} locale={locale} notice={frage === "gestellt" ? t.questions.asked : frage === "info" ? t.questions.infoSent : kauf === "info" ? t.questions.buyInfo : kauf === "frage" ? t.questions.buyQuestion : null} error={frageFehler} />

          <section className="card p-4 md:p-6">
            <h2 className="mb-4 flex items-center gap-2 font-semibold">
              <MessagesSquare className="h-5 w-5 text-neutral-500" aria-hidden /> {tt.history}
            </h2>
            <ol className="relative space-y-4 border-l border-neutral-200 pl-5">
              {timeline.map((item, i) =>
                item.commit ? (
                  <li key={`g${i}`} className="relative text-xs text-neutral-500">
                    <span className="absolute -left-[27px] top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-white" aria-hidden>
                      <GitCommitHorizontal className="h-3 w-3 text-neutral-500" />
                    </span>
                    <b className="text-neutral-700">{item.commit.author ?? "GitHub"}</b> {tt.commitText}{" "}
                    {item.commit.url ? (
                      <a href={item.commit.url} target="_blank" rel="noopener noreferrer" className="font-mono underline">
                        {item.commit.sha.slice(0, 7)}
                      </a>
                    ) : (
                      <span className="font-mono">{item.commit.sha.slice(0, 7)}</span>
                    )}
                    {item.commit.fromKey && (
                      <>
                        {" "}· {tt.commitFrom}{" "}
                        <Link href={`/tickets/${item.commit.fromKey}`} className="underline">
                          {item.commit.fromKey}
                        </Link>
                      </>
                    )}
                    {item.commit.branch && <span> · {item.commit.branch}</span>} · {fmt(item.at)}
                    <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-800">{item.commit.message.split("\n")[0]}</p>
                  </li>
                ) : item.comment ? (
                  <li key={`c${i}`} className="relative">
                    <span className="absolute -left-[27px] top-3 h-3 w-3 rounded-full border-2 border-white bg-brand" aria-hidden />
                    <div className="card p-3">
                      <p className="text-xs text-neutral-500">
                        <b className="text-neutral-800">
                          {item.comment.acted && one(item.comment.acted)
                            ? `${nameOf(one(item.comment.acted))} ${tt.as} ${nameOf(one(item.comment.author))}`
                            : nameOf(one(item.comment.author))}
                        </b>{" "}
                        · {fmt(item.at)}
                      </p>
                      {item.comment.deleted_at ? (
                        <p className="mt-1 flex items-center gap-1.5 text-sm italic text-neutral-500">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          {tt.commentDeleted.replace("{name}", nameOf(one(item.comment.deleted))).replace("{at}", fmt(item.comment.deleted_at))}
                        </p>
                      ) : (
                        <>
                          {item.comment.body && <p className="mt-1 whitespace-pre-wrap text-sm">{withMentions(item.comment.body, mentionPeople)}</p>}
                          {item.comment.body && <TextActions text={item.comment.body} target={locale === "en" ? "en" : "de"} labels={t.textActions} />}
                          {filesOf(item.comment.id).length > 0 && (
                            <div className="mt-2">
                              <FileList files={filesOf(item.comment.id)} small />
                            </div>
                          )}
                          {/* Löschen: wer das Ticket bearbeiten darf (0052); zweiter Klick zur Bestätigung, kein Browser-Dialog */}
                          {(viewer.isAdmin || rights.manage) && (
                            <details className="mt-2 text-xs">
                              <summary className="inline-flex cursor-pointer items-center gap-1 text-neutral-400 hover:text-red-700">
                                <Trash2 className="h-3.5 w-3.5" aria-hidden /> {tt.deleteComment}
                              </summary>
                              <form action={deleteCommentForm} className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-red-50 p-2 text-red-900">
                                <input type="hidden" name="comment" value={item.comment.id} />
                                <input type="hidden" name="key" value={ticket.key} />
                                <span>{tt.deleteCommentConfirm}</span>
                                {/* WICH-29: hold to delete instead of a second click */}
                                <HoldToConfirm label={tt.holdToDelete} />
                              </form>
                            </details>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                ) : (
                  <li key={`e${i}`} className="relative text-xs text-neutral-500">
                    <span className="absolute -left-[25px] top-1 h-2 w-2 rounded-full bg-neutral-300" aria-hidden />
                    <b className="text-neutral-700">
                      {(item.event!.kind === "route_message" || item.event!.kind === "route_check") && item.event!.old_value
                        ? agentLabel({ name: agentName(item.event!.old_value) ?? item.event!.old_value })
                        : who(item.event!.actor, item.event!.as_user)}
                    </b>{" "}
                    {eventText(item.event!)} · {fmt(item.at)}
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
                        <div className="mt-2 card p-3 text-sm text-neutral-800">
                          <DiffText before={item.event!.old_value ?? ""} after={item.event!.new_value ?? ""} />
                        </div>
                        <p className="mt-1 text-[11px] text-neutral-400">{tt.diffLegend}</p>
                      </details>
                    )}
                  </li>
                ),
              )}
            </ol>
            <div className="mt-6 border-t border-neutral-200 pt-4">
              <CommentBox ticketId={ticket.id} t={tt} people={mentionPeople} me={viewer.id} />
            </div>
          </section>
        </div>

        {/* ---------- right: details (like Jira) ---------- */}
        <aside className="space-y-5 lg:sticky lg:top-[calc(var(--topbar-h)+1rem)]">
          <section className="card p-4">
            <h2 className="label-sm mb-2">{tt.details}</h2>

            {/* Status – ideas: own steps */}
            {isIdea && idea && (
              <div className="mb-3 space-y-2">
                <p className="text-xs text-neutral-500">{isCreator ? t.ideas.creatorHint : t.ideas.assigneeHint.replace("{person}", nameOf(ticket.reporter))}</p>
                {rights.manage && (
                  <div className="flex flex-wrap gap-2">
                    {(isCreator
                      ? (["diskussion", "angenommen", "abgelehnt"] as const)
                      : idea === "angenommen" || idea === "abgelehnt"
                        ? ([] as const)
                        : (["diskussion"] as const)
                    )
                      .filter((st) => st !== idea)
                      .map((st) => (
                        <form key={st} action={ideaStatusForm}>
                          <input type="hidden" name="id" value={ticket.id} />
                          <input type="hidden" name="key" value={ticket.key} />
                          <input type="hidden" name="state" value={st} />
                          <button
                            type="submit"
                            className={
                              "btn py-1.5 text-sm " +
                              (st === "angenommen" ? "bg-green-700 text-white hover:bg-green-800" : st === "abgelehnt" ? "btn-secondary text-red-700" : "btn-secondary")
                            }
                          >
                            {t.ideas.actions[st]}
                          </button>
                        </form>
                      ))}
                  </div>
                )}
                {rights.manage && !isCreator && idea !== "zurueck" && idea !== "angenommen" && idea !== "abgelehnt" && (
                  <form action={ideaStatusForm} className="space-y-2">
                    <input type="hidden" name="id" value={ticket.id} />
                    <input type="hidden" name="key" value={ticket.key} />
                    <input type="hidden" name="state" value="zurueck" />
                    <textarea name="comment" required rows={2} placeholder={t.ideas.returnPh} className="field block w-full" />
                    <GermanHint />
                    <button type="submit" className="btn btn-secondary w-full">
                      <Undo2 className="h-4 w-4" aria-hidden /> {t.ideas.actions.zurueck.replace("{person}", nameOf(ticket.reporter))}
                    </button>
                  </form>
                )}
                {idea === "angenommen" && !madeKey && (isCreator || viewer.isAdmin) && (
                  <form action={ideaToTicketForm}>
                    <input type="hidden" name="id" value={ticket.id} />
                    <input type="hidden" name="key" value={ticket.key} />
                    <button type="submit" className="btn btn-primary w-full">
                      <ArrowRight className="h-4 w-4" aria-hidden /> {t.ideas.toTicket}
                    </button>
                  </form>
                )}
              </div>
            )}
            {ticket.reviewer && !rights.finish && ticket.status !== "erledigt" && rights.manage && !isTask && (
              <p className="mb-2 text-xs text-neutral-500">{tt.reviewHint.replace("{person}", nameOf(ticket.reviewer))}</p>
            )}

            <div className="divide-y divide-neutral-100">
              {rights.manage && !reviewing ? (
                // Ein Formular, ein Speichern-Knopf für Status und alle Angaben (vorher zwei getrennte Knöpfe:
                // der obere speicherte nur den Status – eine gewählte Prüfer:in ging verloren).
                // key: nach dem Speichern neu aufbauen, damit die Felder den gespeicherten Stand zeigen.
                <form
                  key={[ticket.status, ticket.assignee?.id, ticket.reviewer?.id, ticket.priority, ticket.due_date, ticket.solution, ticket.cause].join("|")}
                  action={updateTicketForm}
                  className="space-y-0"
                >
                  <input type="hidden" name="id" value={ticket.id} />
                  <input type="hidden" name="key" value={ticket.key} />
                  {!isIdea && isRoute && (
                    <Row label={tt.status}>
                      <input type="hidden" name="status" value={ticket.status} />
                      <span className="py-1.5 text-sm font-medium">{statusLabel(ticket.status)}</span>
                    </Row>
                  )}
                  {!isIdea && isTask && (
                    <>
                      <Row label={tt.status}>
                        <span className="py-1.5 text-sm font-medium">{statusLabel(ticket.status)}</span>
                      </Row>
                      <p className="py-2 text-xs text-neutral-600">
                        {tt.taskLock} <Link href={taskHref} className="font-medium text-brand underline">{tt.taskLockLink}</Link>
                      </p>
                    </>
                  )}
                  {!isIdea && !isRoute && !isTask && (
                    <Row label={tt.status}>
                      <select name="status" defaultValue={ticket.status} className="field w-full py-1.5 font-medium">
                        {STATUSES.map((st) => (
                          <option key={st} value={st} disabled={st === "erledigt" && !canFinish && ticket.status !== "erledigt"}>
                            {statusLabel(st)}
                            {st === "erledigt" && !canFinish && ticket.status !== "erledigt" ? ` – ${!rights.finish ? tt.onlyReviewer : tt.subsOpenShort}` : ""}
                          </option>
                        ))}
                      </select>
                    </Row>
                  )}
                  {/* IT-Tickets: seit 0038 mit verantwortlicher Person (IT-Zuständige); alte IT-Tickets ohne → „–“ */}
                  {(
                    <Row label={tt.responsibleLabel}>
                      <select name="assignee" defaultValue={ticket.assignee?.id ?? ""} className="field w-full py-1.5">
                        {isSupport(ticket.series) && !ticket.assignee && <option value="">–</option>}
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.isTest ? " · Test" : ""}
                          </option>
                        ))}
                      </select>
                    </Row>
                  )}
                  {!isIdea && isTask && <Row label={tt.reviewerLabel}>{ticket.reviewer ? nameOf(ticket.reviewer) : "–"}</Row>}
                  {!isIdea && !isTask && (
                  <Row label={tt.reviewerLabel}>
                    <select name="reviewer" defaultValue={ticket.reviewer?.id ?? ""} className="field w-full py-1.5">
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
                  </Row>
                  )}
                  <Row label={tt.priority}>
                    <select name="priority" defaultValue={ticket.priority} className="field w-full py-1.5">
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {tt.priorities[p]}
                        </option>
                      ))}
                    </select>
                  </Row>
                  {!isSupport(ticket.series) && isTask && <Row label={t.tasks.due}>{ticket.due_date ? fmtDay(ticket.due_date) : "–"}</Row>}
                  {!isSupport(ticket.series) && !isTask && (
                    <Row label={t.tasks.due}>
                      <input type="date" name="due" defaultValue={ticket.due_date ?? ""} className="field w-full py-1.5" />
                    </Row>
                  )}
                  {isSupport(ticket.series) && (
                    <div className="py-2">
                      <SolutionFields ticket={ticket} tt={tt} />
                    </div>
                  )}
                  <div className="py-2">
                    <button type="submit" className="btn btn-primary w-full">
                      {tt.save}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {(!isSupport(ticket.series) || ticket.assignee) && <Row label={tt.responsibleLabel}>{nameOf(ticket.assignee)}</Row>}
                  {!isIdea && <Row label={tt.reviewerLabel}>{ticket.reviewer ? nameOf(ticket.reviewer) : "–"}</Row>}
                  <Row label={tt.priority}>
                    <PriorityBadge priority={ticket.priority} label={tt.priorities[ticket.priority]} />
                  </Row>
                  {!isSupport(ticket.series) && (
                    <Row label={t.tasks.due}>
                      {ticket.due_date ? (
                        <span className={ticket.status !== "erledigt" && ticket.due_date < today ? "font-medium text-red-700" : ""}>{fmtDay(ticket.due_date)}</span>
                      ) : (
                        "–"
                      )}
                    </Row>
                  )}
                </>
              )}
              <Row label={isSupport(ticket.series) ? tt.reportedByLabel : tt.createdByLabel}>{nameOf(ticket.reporter)}</Row>
              <Row label={tt.createdAt}>{fmt(ticket.created_at)}</Row>
              {ticket.done_at && <Row label={tt.doneAtLabel}>{fmt(ticket.done_at)}</Row>}
            </div>
          </section>

          <section className="card space-y-3 p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <Users className="h-4 w-4 text-neutral-500" aria-hidden /> {tt.peopleTitle}
            </h2>
            <p className="text-xs text-neutral-500">{tt.peopleHint}</p>
            {participants.length === 0 ? (
              <p className="text-sm text-neutral-400">{tt.noPeople}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {participants.map((p) => (
                  <li key={p.user_id} className="flex items-center gap-1.5 rounded-full bg-neutral-100 py-1 pl-3 pr-2 text-sm">
                    {nameOf(one(p.person))}
                    {(rights.people || p.user_id === viewer.id) && (
                      <form action={removePerson}>
                        <input type="hidden" name="id" value={ticket.id} />
                        <input type="hidden" name="key" value={ticket.key} />
                        <input type="hidden" name="user" value={p.user_id} />
                        <button type="submit" title={p.user_id === viewer.id ? tt.leave : tt.removePerson} className="rounded-full p-0.5 text-neutral-500 hover:bg-neutral-200 hover:text-red-700">
                          <X className="h-3.5 w-3.5" aria-hidden />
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
                <button type="submit" className="btn btn-secondary">
                  {tt.addPeople}
                </button>
              </form>
            )}
            {isParticipant && !rights.people && <p className="text-xs text-neutral-500">{tt.leaveHint}</p>}
          </section>

          {rights.people && (
            <section className="card p-4">
              <form action={setConfidential} className="space-y-2">
                <input type="hidden" name="id" value={ticket.id} />
                <input type="hidden" name="key" value={ticket.key} />
                <input type="hidden" name="on" value={ticket.confidential ? "0" : "1"} />
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Lock className="h-4 w-4 text-neutral-500" aria-hidden /> {tt.confidential.label}
                </p>
                <p className="text-xs text-neutral-500">{ticket.confidential ? tt.confidential.badge : tt.confidential.hint}</p>
                <button type="submit" className="btn btn-secondary w-full">
                  {ticket.confidential ? tt.confidential.turnOff : tt.confidential.turnOn}
                </button>
              </form>
            </section>
          )}
          {/* move to BUG (0045) – admins only, main tickets of WICH/IT/AUF; the old number keeps working */}
          {admin && !ticket.parent_id && ["WICH", "IT", "AUF"].includes(ticket.series) && (
            <details className="card p-4 text-sm">
              <summary className="inline-flex cursor-pointer items-center gap-2 font-medium text-neutral-700">
                <Bug className="h-4 w-4" aria-hidden /> {tt.bug.move}
              </summary>
              <p className="mt-2 text-neutral-600">{tt.bug.moveText.replace("{key}", ticket.key)}</p>
              <form action={moveToBugForm} className="mt-3">
                <input type="hidden" name="id" value={ticket.id} />
                <input type="hidden" name="key" value={ticket.key} />
                <button type="submit" className="btn btn-secondary">
                  <Bug className="h-4 w-4" aria-hidden /> {tt.bug.moveConfirm.replace("{key}", ticket.key)}
                </button>
              </form>
            </details>
          )}
          {/* delete – admins only (0052); 30 days in Admin → Papierkorb, undo right after */}
          {viewer.isAdmin && (
            <details className="card p-4 text-sm">
              <summary className="inline-flex cursor-pointer items-center gap-2 font-medium text-red-700">
                <Trash2 className="h-4 w-4" aria-hidden /> {t.ideas.del.button}
              </summary>
              <p className="mt-2 text-neutral-600">{(subtickets.length ? t.ideas.del.textSubs : t.ideas.del.text).replace("{n}", String(subtickets.length))}</p>
              <form action={deleteTicketForm} className="mt-3">
                <input type="hidden" name="id" value={ticket.id} />
                <input type="hidden" name="key" value={ticket.key} />
                {/* WICH-29: hold to delete, letting go early cancels */}
                <HoldToConfirm label={t.ideas.del.confirm.replace("{key}", ticket.key)} />
                <p className="mt-1 text-xs text-red-900/80">{tt.holdHint}</p>
              </form>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}

// Attachments: images as preview, everything else (PDF, Word, Excel, PowerPoint) as a chip with its name
function FileList({ files, small = false }: { files: FileRow[]; small?: boolean }) {
  return (
    <div className="flex flex-wrap gap-3">
      {files.map((x) => (
        <a key={x.id} href={ticketFileUrl(x.path)} target="_blank" rel="noreferrer" className="block rounded-lg border border-neutral-200 p-1 hover:border-brand">
          {x.mime?.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ticketFileUrl(x.path)} alt={x.name} className={`${small ? "h-20 max-w-40" : "h-28 max-w-56"} rounded object-cover`} />
          ) : (
            <span className="flex items-center gap-2 px-3 py-2 text-sm">
              <FileText className="h-4 w-4" aria-hidden /> {x.name}
            </span>
          )}
        </a>
      ))}
    </div>
  );
}

// "@Vorname Nachname" im Kommentar hervorheben (nur bekannte Namen, längste zuerst)
function withMentions(body: string, people: { name: string }[]) {
  const names = [...new Set(people.map((p) => p.name).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!names.length || !body.includes("@")) return body;
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = body.split(new RegExp(`(@(?:${names.map(esc).join("|")}))`, "g"));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="rounded bg-brand/10 px-1 font-medium text-brand">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

// Ursache + Lösung bei IT-Tickets (WICH-6.4) – im Details-Formular und beim Freigeben durch die Prüfer:in.
// Pflicht beim Schließen ist nur die Lösung – bei IT; bei BUG freiwillig mit Erinnerung (0046). Die Datenbank prüft das (Fehler „solutionRequired“).
function SolutionFields({ ticket, tt }: { ticket: Ticket; tt: Messages["tickets"] }) {
  return (
    <div id="loesung" className="w-full min-w-64 scroll-mt-24 space-y-2 rounded-md border border-neutral-200 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Wrench className="h-4 w-4 text-neutral-500" aria-hidden /> {tt.solutionTitle}
      </p>
      {/* BUG: Lösung freiwillig (0046) – nur Erinnerung, wenn erledigt und noch leer */}
      {ticket.series === "BUG" && ticket.status === "erledigt" && !ticket.solution && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">{tt.solutionRemindBug}</p>
      )}
      <p className="text-[11px] text-neutral-500">{ticket.series === "BUG" ? tt.solutionHintBug : tt.solutionHint}</p>
      <label className="block text-xs font-medium text-neutral-700">
        {tt.causeLabel} <span className="font-normal text-neutral-500">({tt.optional})</span>
        <textarea name="cause" rows={2} maxLength={4000} defaultValue={ticket.cause ?? ""} placeholder={tt.causePh} className="field mt-1 block w-full py-1.5 text-sm" />
        <GermanHint />
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {tt.solutionLabel}
        <textarea name="solution" rows={3} maxLength={4000} defaultValue={ticket.solution ?? ""} placeholder={tt.solutionPh} className="field mt-1 block w-full py-1.5 text-sm" />
        <GermanHint />
      </label>
    </div>
  );
}
