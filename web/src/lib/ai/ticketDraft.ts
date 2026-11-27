// Ticket-Vorschlag und Agent-Markierung aus einer KI-Antwort (WICH-6.2, WICH-6.7).
// Die KI hängt am Ende ihrer Antwort genau einen Block an:
//   <ticket_vorschlag>{"titel": …, "kategorie": …, "prioritaet": …, "beschreibung": …, "antworten": {…}}</ticket_vorschlag>
// Der Chat zeigt den Text davor als Antwort und den Block als Karte mit „Ticket anlegen“.
// Die KI legt nie selbst etwas an – angelegt wird erst mit dem Klick der Person.
import { CATEGORIES, PRIORITIES } from "@/lib/tickets/types";
import { isAgentId, type AgentId } from "@/lib/ai/agents";

export const DRAFT_OPEN = "<ticket_vorschlag>";
const DRAFT_CLOSE = "</ticket_vorschlag>";
const WORK = ["ja", "eingeschraenkt", "nein"] as const;

export type TicketDraft = {
  title: string;
  category: (typeof CATEGORIES)[number];
  priority: (typeof PRIORITIES)[number];
  description: string;
  answers: { doing?: string; happened?: string; since?: string; work?: (typeof WORK)[number] };
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneOf = <T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] =>
  (list as readonly string[]).includes(String(v)) ? (String(v) as T[number]) : fallback;

// Welcher Agent antwortet? Die Antwort beginnt dann mit [[felix]] (WICH-6.7)
const AGENT_RE = /^\s*\[\[([a-z0-9_-]{1,40})\]\]\s*/;
export function agentOf(raw: string): AgentId | null {
  const m = AGENT_RE.exec(raw);
  return m && isAgentId(m[1]) ? m[1] : null;
}

// Sichtbarer Text: ohne Agent-Markierung und ohne Ticket-Block – auch während des Streamens,
// wenn erst "[[fe" oder "<ticket_vo" angekommen ist
export function visibleText(raw: string): string {
  const head = raw.trimStart();
  if (/^\[\[?[a-z0-9_-]{0,40}\]?$/.test(head)) return ""; // angefangene Markierung zurückhalten
  raw = raw.replace(AGENT_RE, "");
  const i = raw.indexOf("<ticket_vorschlag");
  if (i >= 0) return raw.slice(0, i).trimEnd();
  // angefangener Block am Ende zurückhalten ("<", "<ti", …)
  for (let k = Math.min(raw.length, DRAFT_OPEN.length - 1); k > 0; k--) {
    if (DRAFT_OPEN.startsWith(raw.slice(-k))) return raw.slice(0, -k);
  }
  return raw;
}

export function parseDraft(raw: string): TicketDraft | null {
  const a = raw.indexOf(DRAFT_OPEN);
  const b = raw.indexOf(DRAFT_CLOSE, a + DRAFT_OPEN.length);
  if (a < 0 || b < 0) return null;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(raw.slice(a + DRAFT_OPEN.length, b).trim());
  } catch {
    return null;
  }
  const title = str(j.titel ?? j.title, 200);
  if (!title) return null;
  const ans = (j.antworten ?? j.answers ?? {}) as Record<string, unknown>;
  return {
    title,
    category: oneOf(CATEGORIES, j.kategorie ?? j.category, "sonstiges"),
    priority: oneOf(PRIORITIES, j.prioritaet ?? j.priority, "normal"),
    description: str(j.beschreibung ?? j.description, 10000),
    answers: {
      doing: str(ans.doing, 2000) || undefined,
      happened: str(ans.happened, 2000) || undefined,
      since: str(ans.since, 200) || undefined,
      work: (WORK as readonly string[]).includes(String(ans.work)) ? (String(ans.work) as TicketDraft["answers"]["work"]) : undefined,
    },
  };
}
