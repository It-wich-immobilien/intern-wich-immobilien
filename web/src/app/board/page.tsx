// /board – IT board (admins only): all WICH-x and IT-x tickets in four columns.
// Filter: all / WICH (own development) / IT (reported problems). "Erledigt" shows the last 30 days.
// Five columns incl. "Zur Prüfung" (tickets with a supervisor).
import Link from "next/link";
import { RememberList } from "@/components/shell/RememberList";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { Board, type Card } from "@/components/tickets/Board";
import { nameOf, TICKET_SELECT, withParents, type Ticket } from "@/lib/tickets/types";
import { Alert } from "@/components/ui/Alert";
import { Columns3, Plus } from "lucide-react";

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ serie?: string }> }) {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  if (!viewer.isAdmin || !viewer.viewAdmin) return <Alert kind="error">{tt.errors.notAllowed}</Alert>;

  const { serie } = await searchParams;
  const series = serie === "WICH" || serie === "IT" || serie === "BUG" ? serie : null;
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  let query = supabase
    .from("it_tickets")
    .select(TICKET_SELECT)
    .in("series", ["WICH", "IT", "BUG"]) // tasks (AUF) are under "Aufgaben"
    .or(`status.neq.erledigt,done_at.gte."${since}"`)
    .order("created_at");
  if (series) query = query.eq("series", series);
  const { data, error } = await query;
  if (error) console.error(`[board] ${error.message}`);
  const tickets = await withParents(supabase, (data ?? []) as unknown as Ticket[]);
  // progress of sub-tickets (also done ones older than 30 days)
  const { data: subRows } = await supabase.from("it_tickets").select("parent_id, status").not("parent_id", "is", null);
  const subs = new Map<string, { done: number; total: number }>();
  for (const r of (subRows ?? []) as { parent_id: string; status: string }[]) {
    const s = subs.get(r.parent_id) ?? { done: 0, total: 0 };
    s.total += 1;
    if (r.status === "erledigt") s.done += 1;
    subs.set(r.parent_id, s);
  }

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const age = (d: string) => {
    const days = Math.round((new Date(d).getTime() - Date.now()) / 86400000);
    if (days === 0) {
      const hours = Math.round((new Date(d).getTime() - Date.now()) / 3600000);
      return rtf.format(hours, "hour");
    }
    return rtf.format(days, "day");
  };
  const cards: Card[] = tickets.map((x) => ({
    id: x.id,
    key: x.key,
    series: x.series,
    title: x.title,
    priority: x.priority,
    status: x.status,
    reporter: x.series === "WICH" && x.assignee ? `→ ${nameOf(x.assignee)}` : nameOf(x.reporter),
    age: age(x.created_at),
    parentKey: x.parent?.key ?? null,
    reviewer: x.reviewer ? nameOf(x.reviewer) : null,
    confidential: x.confidential,
    subs: subs.get(x.id) ?? null,
  }));

  const tab = (value: string | null, label: string) => (
    <Link
      href={value ? `/board?serie=${value}` : "/board"}
      className={
        "rounded-lg px-3 py-1.5 text-sm font-medium " +
        (series === value ? "bg-brand/10 text-brand" : "text-neutral-600 hover:bg-neutral-100")
      }
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-5">
      <RememberList />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Columns3 className="h-6 w-6 text-brand" aria-hidden /> {tt.board}
          </h1>
          <p className="text-sm text-neutral-600">{tt.boardIntro}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab(null, tt.filterAll)}
          {tab("WICH", tt.filterWich)}
          {tab("IT", tt.filterIt)}
          {tab("BUG", tt.bug.filter)}
          <Link href="/board/neu" className="btn btn-primary ml-2">
            <Plus className="h-4 w-4" aria-hidden /> {tt.newOwn}
          </Link>
        </div>
      </div>
      {/* key: reset the client board when the data changes */}
      <Board key={cards.map((c) => c.id + c.status).join()} cards={cards} t={tt} />
    </div>
  );
}
