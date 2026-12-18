// /aufgaben – "Aufgaben & Tickets": what concerns me: "Für mich" (I'm responsible), "Von mir" (I gave them),
// "Beteiligt" (I was added), "Ideen" (all ideas IDEE-x). Shows AUF-x tasks and WICH-x/BUG-x tickets (IT-x only on the IT board); ideas only in
// "Ideen" and "Beteiligt". With "Ansicht als …": of the shown person.
import Link from "next/link";
import { RememberList } from "@/components/shell/RememberList";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { nameOf, TICKET_SELECT, todayBerlin, withParents, type Ticket } from "@/lib/tickets/types";
import { PriorityBadge, TicketStatusBadge } from "@/components/tickets/Badges";
import { TasksHeader, type TasksTab } from "@/components/tickets/TasksHeader";
import { CornerDownRight, History, Lock, RotateCcw, Search } from "lucide-react";
import { restoreTicketForm } from "@/lib/tickets/actions";
import { Alert } from "@/components/ui/Alert";
import { Board } from "@/components/tickets/Board";
import { ViewToggle } from "@/components/tickets/ViewToggle";
import { buildCards } from "@/lib/tickets/cards";
import { getTasksView } from "@/lib/prefs";
import { recentTickets } from "@/lib/tickets/recent";

const RANK = { dringend: 0, hoch: 1, normal: 2, niedrig: 3 } as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ ansicht?: string; erledigt?: string; geloescht?: string; id?: string; q?: string; status?: string }> }) {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const ta = t.tasks;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { ansicht, erledigt, geloescht, id: deletedId, q: rawQ, status: rawStatus } = await searchParams;
  // search + status filter (Caleb 16.12.2026): words or number, like on "Alle"
  const q = (rawQ ?? "").replace(/[,()*%"\\]/g, " ").trim().slice(0, 80);
  const STATUSES = ["offen", "neu", "in_arbeit", "wartet", "pruefung", "erledigt", "alle"] as const;
  const status = STATUSES.find((x) => x === rawStatus) ?? "";
  const tab: TasksTab = ansicht === "von-mir" || ansicht === "beteiligt" || ansicht === "pruefen" || ansicht === "ideen" ? ansicht : "fuer-mich";
  const canIdea = viewer.roles.includes("admin") || viewer.roles.includes("management");
  // "Board" view (columns like the IT board) or "Liste". Ideas have their own steps → always list.
  const board = tab !== "ideen" && (await getTasksView()) === "board";
  const showDone = erledigt === "1";
  const supabase = await createClient();

  let query = supabase.from("it_tickets").select(TICKET_SELECT).order("due_date", { ascending: true, nullsFirst: false }).limit(200);
  if (tab === "fuer-mich") query = query.eq("assignee", viewer.id).not("series", "in", "(IT,IDEE)");
  if (tab === "von-mir") query = query.eq("reporter", viewer.id).neq("assignee", viewer.id).not("series", "in", "(IT,IDEE)");
  if (tab === "ideen") query = query.eq("series", "IDEE").order("created_at", { ascending: false });
  // Prüfen: als Prüfer:in – und Marketing-Aufgaben, die ich freigebe (WICH-7.3)
  if (tab === "pruefen") query = query.or(`reviewer.eq.${viewer.id},route_approver.eq.${viewer.id}`);
  if (tab === "beteiligt") {
    const { data: mine } = await supabase.from("it_ticket_participants").select("ticket_id").eq("user_id", viewer.id);
    const list = ((mine ?? []) as { ticket_id: string }[]).map((m) => m.ticket_id);
    query = query.in("id", list.length ? list : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (q) query = query.or(`title.ilike.*${q}*,key.ilike.*${q}*,description.ilike.*${q}*`);
  if (status && status !== "offen" && status !== "alle") query = query.eq("status", status);
  else if (status === "offen") query = query.neq("status", "erledigt");
  if (status) {
    // an explicit status filter replaces "Erledigte zeigen" and the board's 30 days
  } else if (board) {
    // board: open ones + done in the last 30 days (like the IT board)
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    query = query.or(`status.neq.erledigt,done_at.gte."${since}"`);
  } else if (!showDone) query = query.neq("status", "erledigt");
  const [{ data, error }, recent] = await Promise.all([query, recentTickets(supabase, viewer.id, 5)]);
  if (error) console.error(`[aufgaben] ${error.message}`);
  const rows = (await withParents(supabase, (data ?? []) as unknown as Ticket[])).sort(
    (a, b) =>
      Number(b.status === "pruefung" && tab === "pruefen") - Number(a.status === "pruefung" && tab === "pruefen") ||
      (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
      RANK[a.priority] - RANK[b.priority],
  );
  const today = todayBerlin();
  const cards = board
    ? await buildCards(
        supabase,
        rows,
        locale,
        (r) => (tab === "von-mir" ? `${ta.for} ${nameOf(r.assignee)}` : `${ta.from} ${nameOf(r.reporter)}`),
        { today: ta.today },
      )
    : [];
  const back = `/aufgaben?ansicht=${tab}${showDone ? "&erledigt=1" : ""}`;
  const fmtDate = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className={(board ? "" : "mx-auto max-w-5xl ") + "space-y-5"}>
      <RememberList />
      {geloescht && (
        <Alert kind="success">
          <span className="flex flex-wrap items-center gap-3">
            {t.ideas.deleted.replace("{key}", geloescht)}
            {deletedId && (
              <form action={restoreTicketForm}>
                <input type="hidden" name="id" value={deletedId} />
                <input type="hidden" name="key" value={geloescht} />
                <input type="hidden" name="back" value="ticket" />
                <button type="submit" className="inline-flex items-center gap-1 font-medium underline">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {t.ideas.undo}
                </button>
              </form>
            )}
          </span>
        </Alert>
      )}
      <TasksHeader
        tab={tab}
        t={ta}
        canIdea={canIdea}
        ideasLabel={t.ideas.title}
        newIdeaLabel={t.ideas.new}
        extra={
          <span className="flex flex-wrap items-center gap-3">
            {!board && (
              <Link href={`/aufgaben?ansicht=${tab}${showDone ? "" : "&erledigt=1"}`} className="text-sm text-neutral-500 underline">
                {showDone ? ta.hideDone : ta.showDone}
              </Link>
            )}
            {tab !== "ideen" && <ViewToggle view={board ? "board" : "liste"} back={back} labels={{ list: ta.viewList, board: ta.viewBoard }} />}
          </span>
        }
      />

      {/* search, status filter and the last five tickets worked on */}
      <section className="card space-y-3 p-4">
        <form action="/aufgaben" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="ansicht" value={tab} />
          <label className="relative min-w-[14rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden />
            <input name="q" defaultValue={q} placeholder={ta.search.placeholder} aria-label={ta.search.placeholder} className="field w-full pl-9" />
          </label>
          <select name="status" defaultValue={status} aria-label={ta.search.status} className="field w-auto">
            <option value="">{ta.search.statusDefault}</option>
            <option value="offen">{ta.search.open}</option>
            {(["neu", "in_arbeit", "wartet", "pruefung", "erledigt"] as const).map((x) => (
              <option key={x} value={x}>
                {tt.statuses[x]}
              </option>
            ))}
            <option value="alle">{ta.search.all}</option>
          </select>
          <button type="submit" className="btn btn-primary px-4 py-2">{ta.search.go}</button>
          {(q || status) && (
            <Link href={`/aufgaben?ansicht=${tab}`} className="text-sm text-neutral-500 underline">
              {ta.search.reset}
            </Link>
          )}
        </form>
        {recent.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="flex items-center gap-1 text-neutral-500">
              <History className="h-4 w-4" aria-hidden /> {ta.search.recent}:
            </span>
            {recent.map((r) => (
              <Link key={r.id} href={`/tickets/${r.key}`} className="rounded-full border border-neutral-200 px-3 py-1 hover:border-brand hover:text-brand dark:border-neutral-700">
                <b className="mr-1 text-xs text-neutral-500">{r.key}</b>
                {r.title.length > 40 ? `${r.title.slice(0, 40)}…` : r.title}
              </Link>
            ))}
          </div>
        )}
      </section>

      {board ? (
        rows.length === 0 ? (
          <section className="card"><p className="p-6 text-sm text-neutral-500">{ta.empty}</p></section>
        ) : (
          <Board key={cards.map((c) => c.id + c.status).join()} cards={cards} t={tt} />
        )
      ) : (
      <section className="card">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">{tab === "ideen" ? t.ideas.empty : ta.empty}</p>
        ) : (
          <ul className="divide-y divide-neutral-200">
            {rows.map((r) => {
              const overdue = r.due_date && r.due_date < today && r.status !== "erledigt";
              const dueToday = r.due_date === today && r.status !== "erledigt";
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                  <Link href={`/tickets/${r.key}`} className="min-w-0 flex-1 font-medium hover:underline">
                    <span className="mr-2 text-xs font-semibold text-neutral-500">{r.key}</span>
                    {r.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 text-neutral-500" aria-hidden />}
                    <span className={r.status === "erledigt" ? "text-neutral-400 line-through" : ""}>{r.title}</span>
                    {r.parent && <span className="ml-2 text-xs font-normal text-neutral-500"><CornerDownRight className="mr-0.5 inline h-3 w-3 align-[-1px]" aria-hidden />{r.parent.key}</span>}
                  </Link>
                  <span className="text-xs text-neutral-500">
                    {tab === "ideen"
                      ? `${ta.from} ${nameOf(r.reporter)} · ${ta.for} ${nameOf(r.assignee)}`
                      : tab === "von-mir"
                        ? `${ta.for} ${nameOf(r.assignee)}`
                        : `${ta.from} ${nameOf(r.reporter)}`}
                  </span>
                  {r.due_date && (
                    <span className={"text-xs font-medium " + (overdue ? "text-red-700" : dueToday ? "text-amber-800" : "text-neutral-600")}>
                      
                      {dueToday ? ta.today : fmtDate(r.due_date)}
                    </span>
                  )}
                  <PriorityBadge priority={r.priority} label={tt.priorities[r.priority]} />
                  <TicketStatusBadge ticket={r} tt={tt} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
      )}
    </div>
  );
}
