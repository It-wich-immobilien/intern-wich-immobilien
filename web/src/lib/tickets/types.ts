// Tickets (WICH-3.2/3.3): WICH-x development, IT-x reported problems, AUF-x tasks. Shared values for pages, forms, board.
export const STATUSES = ["neu", "in_arbeit", "wartet", "pruefung", "erledigt"] as const;
export const PRIORITIES = ["niedrig", "normal", "hoch", "dringend"] as const;
export const CATEGORIES = ["anmeldung", "wiki", "ki_chat", "onoffice", "geraet", "email", "sonstiges"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Category = (typeof CATEGORIES)[number];

export type Person = { id: string; full_name: string | null; email: string } | null;

export type Ticket = {
  id: string;
  key: string; // WICH-5, IT-3
  series: "WICH" | "IT" | "AUF";
  number: number;
  title: string;
  description: string;
  category: Category | null;
  answers: Record<string, string>;
  priority: Priority;
  status: Status;
  created_at: string;
  updated_at: string;
  done_at: string | null;
  reporter: Person;
  assignee: Person;
  confidential: boolean; // 🔒 only people involved can see it
  reviewer: Person; // Prüfer:in / supervisor – with one, only they can set "Erledigt"
  due_date: string | null; // YYYY-MM-DD
  parent_id: string | null;
  parent?: { id: string; key: string; title: string } | null; // sub-ticket of … (filled by withParents)
};

// Adds key + title of the parent ticket. (Loaded separately: a ticket table pointing to itself
// cannot be joined reliably in one query – that made the lists come back empty.)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function withParents<T extends Ticket>(supabase: any, tickets: T[]): Promise<T[]> {
  const ids = [...new Set(tickets.map((t) => t.parent_id).filter(Boolean))] as string[];
  if (!ids.length) return tickets.map((t) => ({ ...t, parent: null }));
  const { data } = await supabase.from("it_tickets").select("id, key, title").in("id", ids);
  const byId = new Map(((data ?? []) as { id: string; key: string; title: string }[]).map((p) => [p.id, p]));
  return tickets.map((t) => ({ ...t, parent: t.parent_id ? byId.get(t.parent_id) ?? null : null }));
}

export const TICKET_SELECT =
  "id, key, series, number, title, description, category, answers, priority, status, created_at, updated_at, done_at, reporter:profiles!it_tickets_reporter_fkey(id, full_name, email), due_date, assignee:profiles!it_tickets_assignee_fkey(id, full_name, email), parent_id, confidential, reviewer:profiles!it_tickets_reviewer_fkey(id, full_name, email)";

export const nameOf = (p: Person) => p?.full_name || p?.email || "–";

// Colours for priority badges
export const PRIORITY_STYLE: Record<Priority, string> = {
  niedrig: "bg-neutral-100 text-neutral-600",
  normal: "bg-blue-50 text-blue-800",
  hoch: "bg-amber-100 text-amber-900",
  dringend: "bg-red-100 text-red-800",
};

// WICH-3, IT-12, AUF-5 – sub-tickets with a dot: WICH-3.1, AUF-5.2
export const isKey = (s: string) => /^(WICH|IT|AUF)-\d{1,6}(\.\d{1,4})?$/.test(s);
export const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

// Today in Berlin as YYYY-MM-DD (for "due today" / "overdue")
export const todayBerlin = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
