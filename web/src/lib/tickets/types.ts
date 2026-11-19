// Tickets (WICH-3.2/3.3): WICH-x development, IT-x reported problems, AUF-x tasks. Shared values for pages, forms, board.
export const STATUSES = ["neu", "in_arbeit", "wartet", "erledigt"] as const;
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
  due_date: string | null; // YYYY-MM-DD
  parent: { id: string; key: string; title: string } | null; // sub-ticket of …
};

export const TICKET_SELECT =
  "id, key, series, number, title, description, category, answers, priority, status, created_at, updated_at, done_at, reporter:profiles!it_tickets_reporter_fkey(id, full_name, email), due_date, assignee:profiles!it_tickets_assignee_fkey(id, full_name, email), parent:it_tickets!it_tickets_parent_id_fkey(id, key, title)";

export const nameOf = (p: Person) => p?.full_name || p?.email || "–";

// Colours for priority badges
export const PRIORITY_STYLE: Record<Priority, string> = {
  niedrig: "bg-neutral-100 text-neutral-600",
  normal: "bg-blue-50 text-blue-800",
  hoch: "bg-amber-100 text-amber-900",
  dringend: "bg-red-100 text-red-800",
};

export const isKey = (s: string) => /^(WICH|IT|AUF)-\d{1,6}$/.test(s);
export const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

// Today in Berlin as YYYY-MM-DD (for "due today" / "overdue")
export const todayBerlin = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
