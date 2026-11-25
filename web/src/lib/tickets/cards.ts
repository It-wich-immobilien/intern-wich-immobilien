// Turns tickets into board cards (used by the IT board, "Aufgaben & Tickets" and "Alle" in board view).
// Adds: sub-ticket progress, age ("vor 3 Tagen"), deadline label with colour.
import type { Card } from "@/components/tickets/Board";
import { nameOf, todayBerlin, type Ticket } from "@/lib/tickets/types";

export const VIEW_COOKIE = "tasks_view"; // "liste" | "board" – remembered per browser

export async function buildCards(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  tickets: Ticket[],
  locale: string,
  who: (t: Ticket) => string,
  labels: { today: string },
): Promise<Card[]> {
  const ids = tickets.map((t) => t.id);
  const subs = new Map<string, { done: number; total: number }>();
  if (ids.length) {
    const { data } = await supabase.from("it_tickets").select("parent_id, status").in("parent_id", ids);
    for (const r of (data ?? []) as { parent_id: string; status: string }[]) {
      const s = subs.get(r.parent_id) ?? { done: 0, total: 0 };
      s.total += 1;
      if (r.status === "erledigt") s.done += 1;
      subs.set(r.parent_id, s);
    }
  }
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const age = (d: string) => {
    const days = Math.round((new Date(d).getTime() - Date.now()) / 86400000);
    if (days === 0) return rtf.format(Math.round((new Date(d).getTime() - Date.now()) / 3600000), "hour");
    return rtf.format(days, "day");
  };
  const today = todayBerlin();
  const fmtDay = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { weekday: "short", day: "numeric", month: "short" });

  return tickets.map((x) => {
    const open = x.status !== "erledigt";
    const due = x.due_date
      ? {
          label: x.due_date === today ? labels.today : fmtDay(x.due_date),
          tone: open && x.due_date < today ? ("overdue" as const) : open && x.due_date === today ? ("today" as const) : null,
        }
      : null;
    return {
      id: x.id,
      key: x.key,
      series: x.series,
      title: x.title,
      priority: x.priority,
      status: x.status,
      reporter: who(x),
      age: age(x.created_at),
      parentKey: x.parent?.key ?? null,
      reviewer: x.reviewer ? nameOf(x.reviewer) : null,
      confidential: x.confidential,
      subs: subs.get(x.id) ?? null,
      due,
    };
  });
}
