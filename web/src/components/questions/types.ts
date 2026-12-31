// One question between management and IT & KI (WICH-26.1), as loaded for "Bei mir" and the ticket page.
export type QPerson = { full_name: string | null; email: string } | null;
export type Question = {
  id: string;
  ticket_id: string | null;
  kind: "frage" | "info" | "bitte" | "aufgabe";
  asked_by: string;
  asked_to: string;
  title: string;
  short_text: string;
  more_context: string;
  suggestion: string | null;
  choices: string[];
  facts?: { name: string; wert: string; offen?: boolean }[];
  status: "offen" | "beantwortet" | "erledigt" | "rueckgaengig_machen" | "ungelesen"
    | "wartet_auf_tag" | "in_arbeit" | "zur_freigabe" | "neu_planen" | "ueberfaellig";
  // Aufgabe (WICH-26.2): zugesagt bis, erster Tag, eilig, kaputt
  due_at?: string | null;
  check_state?: "gefragt" | "ja" | "entfaellt" | null; // T5/T6 „Klappt es morgen?“
  reply_by?: string | null;    // T8: answer by (overdue)
  important?: boolean;         // T10 „Wichtig“
  earlier_text?: string | null; // T13 „Früher nötig“: what the management wrote
  plan?: { id: string; title: string; day: string }[] | null; // T11: first row = this task
  done_text?: string | null;   // F1 „Was ist neu?“
  show_kind?: "bilder" | "video" | "testsystem" | "ohne" | null;
  show_where?: string | null;
  show_files?: string[] | null; // paths in the bucket "aufgaben-nachweis"
  done_at?: string | null;      // F5
  return_text?: string | null;  // F4 „Was passt nicht?“
  return_mark?: { file: string; x: number; y: number } | null;
  first_due?: string | null;
  urgent_reason?: string | null;
  broken?: boolean;
  answer_kind: "ja" | "ja_zusatz" | "nein" | "auswahl" | null;
  answer_text: string | null;
  answered_at: string | null;
  followup_text: string | null;
  followup_at: string | null;
  followup_by?: string | null;
  followup_choices?: string[];
  followup_suggestion?: string | null; // 1-09: the proposal of a Rückfrage, shown as "Vorschlag"
  followup_last?: { by: string; text: string; frage: string } | null;
  images?: string[];
  with_since: string;
  updated_at?: string;
  source_question?: string | null;
  created_at: string;
  ticket: { key: string; title: string } | { key: string; title: string }[] | null;
  purchase?: { id: string; what: string; recurring: boolean; status: string; amount: number; booked_at: string | null; ends_on: string | null; decided: string }[] | null;
  asker: QPerson | QPerson[];
  askee: QPerson | QPerson[];
};
export const Q_SELECT =
  "id, ticket_id, kind, facts, asked_by, asked_to, title, short_text, more_context, suggestion, choices, status, answer_kind, answer_text, answered_at, followup_text, followup_at, followup_by, followup_choices, followup_last, images, with_since, created_at, updated_at, source_question, due_at, first_due, urgent_reason, broken, followup_suggestion, check_state, reply_by, important, earlier_text, plan, done_text, show_kind, show_where, show_files, done_at, return_text, return_mark, " +
  "ticket:it_tickets(key, title), asker:profiles!ticket_questions_asked_by_fkey(full_name, email), askee:profiles!ticket_questions_asked_to_fkey(full_name, email), purchase:it_purchases(id, what, recurring, status, amount, booked_at, ends_on, decided)";

const one = <X,>(v: X | X[] | null | undefined): X | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
export const qTicket = (q: Question) => one(q.ticket);
export const personName = (p: QPerson | QPerson[]) => {
  const x = one(p);
  return x ? x.full_name || x.email : "";
};
// rule Z1 (who is on it): see withWhom in lib/questions/view.ts – the same as public.question_with
export type Purchase = { id: string; ticket_id: string; question_id: string | null; what: string; amount: number; recurring: boolean; decided: "selbst" | "gefragt"; status: "offen" | "genehmigt" | "abgelehnt" | "gebucht" | "rueckgaengig" | "gekuendigt" | "zurueckgegeben" | "bleibt"; ends_on?: string | null; booked_at: string | null; created_by: string; created_at: string };

export { withWhom as questionWith } from "@/lib/questions/view";
