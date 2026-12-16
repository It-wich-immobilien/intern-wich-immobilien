// One question between management and IT & KI (WICH-26.1), as loaded for "Bei mir" and the ticket page.
export type QPerson = { full_name: string | null; email: string } | null;
export type Question = {
  id: string;
  ticket_id: string;
  kind: "frage" | "info" | "regel";
  asked_by: string;
  asked_to: string;
  title: string;
  short_text: string;
  more_context: string;
  suggestion: string | null;
  choices: string[];
  facts?: { name: string; wert: string; offen?: boolean }[];
  status: "offen" | "rueckfrage" | "beantwortet" | "erledigt" | "rueckgaengig";
  answer_kind: "ja" | "ja_zusatz" | "nein" | "auswahl" | null;
  answer_text: string | null;
  answered_at: string | null;
  followup_text: string | null;
  followup_at: string | null;
  with_since: string;
  updated_at?: string;
  source_question?: string | null;
  created_at: string;
  ticket: { key: string; title: string } | { key: string; title: string }[] | null;
  purchase?: { id: string; what: string; recurring: boolean; status: string }[] | null;
  asker: QPerson | QPerson[];
  askee: QPerson | QPerson[];
};
export const Q_SELECT =
  "id, ticket_id, kind, facts, asked_by, asked_to, title, short_text, more_context, suggestion, choices, status, answer_kind, answer_text, answered_at, followup_text, followup_at, with_since, created_at, updated_at, source_question, " +
  "ticket:it_tickets(key, title), asker:profiles!ticket_questions_asked_by_fkey(full_name, email), askee:profiles!ticket_questions_asked_to_fkey(full_name, email), purchase:it_purchases(id, what, recurring, status)";

const one = <X,>(v: X | X[] | null | undefined): X | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
export const qTicket = (q: Question) => one(q.ticket);
export const personName = (p: QPerson | QPerson[]) => {
  const x = one(p);
  return x ? x.full_name || x.email : "";
};
// rule Z1: who is on it – same as public.question_with in the database
export type Purchase = { id: string; ticket_id: string; question_id: string | null; what: string; amount: number; recurring: boolean; decided: "selbst" | "gefragt"; status: "offen" | "genehmigt" | "abgelehnt" | "gebucht" | "rueckgaengig" | "gekuendigt" | "zurueckgegeben" | "bleibt"; ends_on?: string | null; booked_at: string | null; created_by: string; created_at: string };

export const questionWith = (q: Pick<Question, "status" | "asked_by" | "asked_to">) =>
  q.status === "erledigt" ? null : q.status === "offen" ? q.asked_to : q.asked_by;
