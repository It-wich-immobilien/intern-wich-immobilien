// /tickets/alle – tab "Alle" in "Aufgaben & Tickets": all tickets and tasks of the company (WICH, IT, AUF). Everyone may see everything;
// the own dashboard only shows what concerns you. Filters: text, series, status, person (+ in which role),
// priority, overdue. Filters are in the address (GET), so a filtered list can be bookmarked or shared.
import Link from "next/link";
import { RememberList } from "@/components/shell/RememberList";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { getPeople } from "@/lib/tickets/people";
import { nameOf, PRIORITIES, STATUSES, TICKET_SELECT, todayBerlin, withParents, type Ticket, isSupport } from "@/lib/tickets/types";
import { PriorityBadge, TicketStatusBadge } from "@/components/tickets/Badges";
import { TasksHeader } from "@/components/tickets/TasksHeader";
import { AlarmClock, CornerDownRight, Lock } from "lucide-react";
import { Board } from "@/components/tickets/Board";
import { ViewToggle } from "@/components/tickets/ViewToggle";
import { buildCards } from "@/lib/tickets/cards";
import { getTasksView } from "@/lib/prefs";

const PAGE = 100;
type Params = {
  q?: string; serie?: string; status?: string; person?: string; rolle?: string; prio?: string; faellig?: string; seite?: string;
};

export default async function AllTickets({ searchParams }: { searchParams: Promise<Params> }) {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const ta = t.allTickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const p = await searchParams;
  const q = (p.q ?? "").replace(/[,()*%"\\]/g, " ").trim().slice(0, 80);
  const serie = ["WICH", "IT", "AUF", "BUG"].includes(p.serie ?? "") ? p.serie! : "";
  const status = p.status === "alle" || p.status === "erledigt" || (STATUSES as readonly string[]).includes(p.status ?? "") ? p.status! : "offen";
  const person = /^[0-9a-f-]{36}$/.test(p.person ?? "") ? p.person! : "";
  const rolle = ["verantwortlich", "erstellt", "pruefer", "beteiligt"].includes(p.rolle ?? "") ? p.rolle! : "alle";
  const prio = (PRIORITIES as readonly string[]).includes(p.prio ?? "") ? p.prio! : "";
  const overdue = p.faellig === "ueberfaellig";
  const page = Math.max(0, Number(p.seite) || 0);
  const today = todayBerlin();

  const board = (await getTasksView()) === "board"; // "Liste" or "Board" (columns like the IT board), saved per person
  const supabase = await createClient();
  const people = await getPeople(viewer);

  let query = supabase
    .from("it_tickets")
    .select(TICKET_SELECT, { count: "exact" })
    .order("updated_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (q) query = query.or(`title.ilike.*${q}*,key.ilike.*${q}*,description.ilike.*${q}*`);
  if (serie) query = query.eq("series", serie);
  if (board) query = query.neq("series", "IDEE"); // ideas have their own steps
  if (status === "offen") {
    if (board) {
      // board: open ones + done in the last 30 days, so the "Erledigt" column is not empty
      const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
      query = query.or(`status.neq.erledigt,done_at.gte."${since}"`);
    } else query = query.neq("status", "erledigt");
  } else if (status !== "alle") query = query.eq("status", status);
  if (prio) query = query.eq("priority", prio);
  if (overdue) query = query.lt("due_date", today).neq("status", "erledigt");
  if (person) {
    // in which role? participants are in their own table
    let partIds: string[] = [];
    if (rolle === "beteiligt" || rolle === "alle") {
      const { data } = await supabase.from("it_ticket_participants").select("ticket_id").eq("user_id", person);
      partIds = ((data ?? []) as { ticket_id: string }[]).map((r) => r.ticket_id);
    }
    if (rolle === "verantwortlich") query = query.eq("assignee", person);
    else if (rolle === "erstellt") query = query.eq("reporter", person);
    else if (rolle === "pruefer") query = query.eq("reviewer", person);
    else if (rolle === "beteiligt") query = query.in("id", partIds.length ? partIds : ["00000000-0000-0000-0000-000000000000"]);
    else
      query = query.or(
        [`assignee.eq.${person}`, `reporter.eq.${person}`, `reviewer.eq.${person}`, ...(partIds.length ? [`id.in.(${partIds.join(",")})`] : [])].join(","),
      );
  }
  const { data, count, error } = await query;
  if (error) console.error(`[alle tickets] ${error.message}`);
  const rows = await withParents(supabase, (data ?? []) as unknown as Ticket[]);
  const total = count ?? rows.length;

  const fmtDay = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "short" });
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Berlin" });
  const field = "field py-1.5";
  const cards = board
    ? await buildCards(
        supabase,
        rows,
        locale,
        (r) => (isSupport(r.series) && !r.assignee ? `${tt.reportedBy} ${nameOf(r.reporter)}` : `→ ${nameOf(r.assignee)}`),
        { today: t.tasks.today },
      )
    : [];
  const back = `/tickets/alle?${new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString()}`;
  const pageLink = (n: number) => {
    const sp = new URLSearchParams(Object.entries(p).filter(([k, v]) => k !== "seite" && v) as [string, string][]);
    if (n) sp.set("seite", String(n));
    return `/tickets/alle?${sp.toString()}`;
  };

  return (
    <div className="space-y-5">
      <RememberList />
      <TasksHeader tab="alle" t={t.tasks} canIdea={viewer.roles.includes("admin") || viewer.roles.includes("management")} ideasLabel={t.ideas.title} newIdeaLabel={t.ideas.new} />

      <form method="get" className="card flex flex-wrap items-end gap-2 p-3">
        <label className="text-xs text-neutral-500">
          {ta.search}
          <input name="q" defaultValue={q} placeholder={ta.searchPh} className={`${field} mt-1 block w-56`} />
        </label>
        <label className="text-xs text-neutral-500">
          {ta.series}
          <select name="serie" defaultValue={serie} className={`${field} mt-1 block`}>
            <option value="">{ta.any}</option>
            <option value="WICH">WICH – {ta.seriesWich}</option>
            <option value="IT">IT – {ta.seriesIt}</option>
            <option value="AUF">AUF – {ta.seriesAuf}</option>
            <option value="BUG">BUG – {tt.bug.filter}</option>
            <option value="IDEE">IDEE – {t.ideas.title}</option>
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {tt.status}
          <select name="status" defaultValue={status} className={`${field} mt-1 block`}>
            <option value="offen">{ta.open}</option>
            <option value="erledigt">{tt.statuses.erledigt}</option>
            <option value="alle">{ta.any}</option>
            {STATUSES.filter((s) => s !== "erledigt").map((s) => (
              <option key={s} value={s}>
                {tt.statuses[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {ta.person}
          <select name="person" defaultValue={person} className={`${field} mt-1 block`}>
            <option value="">{ta.anyone}</option>
            {people.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.isTest ? " · Test" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {ta.role}
          <select name="rolle" defaultValue={rolle} className={`${field} mt-1 block`}>
            <option value="alle">{ta.roles.alle}</option>
            <option value="verantwortlich">{ta.roles.verantwortlich}</option>
            <option value="erstellt">{ta.roles.erstellt}</option>
            <option value="pruefer">{ta.roles.pruefer}</option>
            <option value="beteiligt">{ta.roles.beteiligt}</option>
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {tt.priority}
          <select name="prio" defaultValue={prio} className={`${field} mt-1 block`}>
            <option value="">{ta.any}</option>
            {PRIORITIES.map((x) => (
              <option key={x} value={x}>
                {tt.priorities[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="faellig" value="ueberfaellig" defaultChecked={overdue} /> <AlarmClock className="inline h-4 w-4 align-[-3px] text-red-600" aria-hidden /> {ta.overdue}
        </label>
        <button type="submit" className="btn btn-primary">
          {ta.filter}
        </button>
        <Link href="/tickets/alle" className="pb-1.5 text-sm text-neutral-500 underline">
          {ta.reset}
        </Link>
        <Link href={`/tickets/alle?person=${viewer.id}`} className="pb-1.5 text-sm text-neutral-500 underline">
          {ta.mine}
        </Link>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-500">{ta.count.replace("{n}", String(total))}</p>
        <ViewToggle view={board ? "board" : "liste"} back={back} labels={{ list: t.tasks.viewList, board: t.tasks.viewBoard }} />
      </div>

      {board ? (
        <Board key={cards.map((c) => c.id + c.status).join()} cards={cards} t={tt} />
      ) : (
      <>
      {/* Phone: cards instead of the table */}
      <ul className="space-y-2 md:hidden">
        {rows.length === 0 && <li className="card p-4 text-center text-sm text-neutral-500">{ta.empty}</li>}
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/tickets/${r.key}`} className="card block p-4 active:bg-neutral-50">
              <p className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-500">
                  {r.key}
                  {r.parent && <span className="ml-1 font-normal"><CornerDownRight className="mr-0.5 inline h-3 w-3 align-[-1px]" aria-hidden />{r.parent.key}</span>}
                </span>
                <TicketStatusBadge ticket={r} tt={tt} />
              </p>
              <p className="mt-1 font-medium">
                {r.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 text-neutral-500" aria-hidden />}
                {r.title}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <span>{isSupport(r.series) && !r.assignee ? nameOf(r.reporter) : nameOf(r.assignee)}</span>
                <PriorityBadge priority={r.priority} label={tt.priorities[r.priority]} />
                {r.due_date && (
                  <span className={r.due_date < today && r.status !== "erledigt" ? "font-medium text-red-700" : ""}>{fmtDay(r.due_date)}</span>
                )}
              </p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-3 py-2">{ta.cols.ticket}</th>
              <th className="px-3 py-2">{ta.cols.responsible}</th>
              <th className="px-3 py-2">{ta.cols.reviewer}</th>
              <th className="px-3 py-2">{tt.status}</th>
              <th className="px-3 py-2">{tt.priority}</th>
              <th className="px-3 py-2">{ta.cols.due}</th>
              <th className="px-3 py-2">{ta.cols.updated}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-neutral-500">
                  {ta.empty}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-neutral-50">
                <td className="px-3 py-2">
                  <Link href={`/tickets/${r.key}`} className="font-medium hover:underline">
                    <span className="mr-2 text-xs font-semibold text-neutral-500">{r.key}</span>
                    {r.title}
                    {r.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 text-neutral-500" aria-hidden />}
                  </Link>
                  {r.parent && <span className="ml-2 text-xs text-neutral-500"><CornerDownRight className="mr-0.5 inline h-3 w-3 align-[-1px]" aria-hidden />{r.parent.key}</span>}
                </td>
                <td className="px-3 py-2 text-neutral-600">{isSupport(r.series) && !r.assignee ? `${tt.reportedBy} ${nameOf(r.reporter)}` : nameOf(r.assignee)}</td>
                <td className="px-3 py-2 text-neutral-600">{r.reviewer ? nameOf(r.reviewer) : "–"}</td>
                <td className="px-3 py-2">
                  <TicketStatusBadge ticket={r} tt={tt} />
                </td>
                <td className="px-3 py-2">
                  <PriorityBadge priority={r.priority} label={tt.priorities[r.priority]} />
                </td>
                <td className={"px-3 py-2 " + (r.due_date && r.due_date < today && r.status !== "erledigt" ? "font-medium text-red-700" : "text-neutral-600")}>
                  {r.due_date ? fmtDay(r.due_date) : "–"}
                </td>
                <td className="px-3 py-2 text-neutral-500">{fmt(r.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>
      )}

      {total > PAGE && (
        <div className="flex items-center gap-3 text-sm">
          {page > 0 && (
            <Link href={pageLink(page - 1)} className="underline">
              ← {ta.prev}
            </Link>
          )}
          <span className="text-neutral-500">
            {page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} / {total}
          </span>
          {(page + 1) * PAGE < total && (
            <Link href={pageLink(page + 1)} className="underline">
              {ta.next} →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
