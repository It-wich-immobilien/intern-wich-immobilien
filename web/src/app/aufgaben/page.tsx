// /aufgaben – tasks and tickets that concern me: "Für mich" (I'm responsible), "Von mir" (I gave them),
// "Beteiligt" (I was added). Shows AUF-x tasks and WICH-x/IT-x tickets. With "Ansicht als …": of the shown person.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { nameOf, TICKET_SELECT, todayBerlin, withParents, type Ticket } from "@/lib/tickets/types";
import { PriorityBadge, StatusBadge } from "@/components/tickets/Badges";

const RANK = { dringend: 0, hoch: 1, normal: 2, niedrig: 3 } as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ ansicht?: string; erledigt?: string }> }) {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const ta = t.tasks;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { ansicht, erledigt } = await searchParams;
  const tab = ansicht === "von-mir" || ansicht === "beteiligt" || ansicht === "pruefen" ? ansicht : "fuer-mich";
  const showDone = erledigt === "1";
  const supabase = await createClient();

  let query = supabase.from("it_tickets").select(TICKET_SELECT).order("due_date", { ascending: true, nullsFirst: false }).limit(200);
  if (tab === "fuer-mich") query = query.eq("assignee", viewer.id).neq("series", "IT");
  if (tab === "von-mir") query = query.eq("reporter", viewer.id).neq("assignee", viewer.id).neq("series", "IT");
  if (tab === "pruefen") query = query.eq("reviewer", viewer.id);
  if (tab === "beteiligt") {
    const { data: mine } = await supabase.from("it_ticket_participants").select("ticket_id").eq("user_id", viewer.id);
    const list = ((mine ?? []) as { ticket_id: string }[]).map((m) => m.ticket_id);
    query = query.in("id", list.length ? list : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (!showDone) query = query.neq("status", "erledigt");
  const { data, error } = await query;
  if (error) console.error(`[aufgaben] ${error.message}`);
  const rows = (await withParents(supabase, (data ?? []) as unknown as Ticket[])).sort(
    (a, b) =>
      Number(b.status === "pruefung" && tab === "pruefen") - Number(a.status === "pruefung" && tab === "pruefen") ||
      (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
      RANK[a.priority] - RANK[b.priority],
  );
  const today = todayBerlin();
  const fmtDate = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { weekday: "short", day: "numeric", month: "short" });

  const tabLink = (value: string, label: string) => (
    <Link
      href={`/aufgaben?ansicht=${value}${showDone ? "&erledigt=1" : ""}`}
      className={"rounded-md px-3 py-1.5 text-sm font-medium " + (tab === value ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100")}
    >
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">✅ {ta.title}</h1>
          <p className="text-sm text-neutral-600">{ta.intro}</p>
        </div>
        <Link href="/aufgaben/neu" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">
          ＋ {ta.new}
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabLink("fuer-mich", ta.tabs.forMe)}
        {tabLink("von-mir", ta.tabs.fromMe)}
        {tabLink("pruefen", ta.tabs.review)}
        {tabLink("beteiligt", ta.tabs.involved)}
        <Link href={`/aufgaben?ansicht=${tab}${showDone ? "" : "&erledigt=1"}`} className="ml-auto text-sm text-neutral-500 underline">
          {showDone ? ta.hideDone : ta.showDone}
        </Link>
      </div>

      <section className="rounded-lg border border-neutral-200 bg-white">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">{ta.empty}</p>
        ) : (
          <ul className="divide-y divide-neutral-200">
            {rows.map((r) => {
              const overdue = r.due_date && r.due_date < today && r.status !== "erledigt";
              const dueToday = r.due_date === today && r.status !== "erledigt";
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                  <Link href={`/tickets/${r.key}`} className="min-w-0 flex-1 font-medium hover:underline">
                    <span className="mr-2 text-xs font-semibold text-neutral-500">{r.key}</span>
                    {r.confidential && <span className="mr-1">🔒</span>}
                    <span className={r.status === "erledigt" ? "text-neutral-400 line-through" : ""}>{r.title}</span>
                    {r.parent && <span className="ml-2 text-xs font-normal text-neutral-500">↳ {r.parent.key}</span>}
                  </Link>
                  <span className="text-xs text-neutral-500">
                    {tab === "von-mir" ? `${ta.for} ${nameOf(r.assignee)}` : `${ta.from} ${nameOf(r.reporter)}`}
                  </span>
                  {r.due_date && (
                    <span className={"text-xs font-medium " + (overdue ? "text-red-700" : dueToday ? "text-amber-800" : "text-neutral-600")}>
                      {overdue ? "⏰ " : "📅 "}
                      {dueToday ? ta.today : fmtDate(r.due_date)}
                    </span>
                  )}
                  <PriorityBadge priority={r.priority} label={tt.priorities[r.priority]} />
                  <StatusBadge status={r.status} label={tt.statuses[r.status]} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
