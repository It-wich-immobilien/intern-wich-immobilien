// Vorschläge und Agent-Markierung aus einer KI-Antwort (WICH-6.2, WICH-6.7, WICH-8).
// Die KI hängt am Ende ihrer Antwort höchstens einen Block an:
//   Felix (IT):  <ticket_vorschlag>{"titel", "kategorie", "prioritaet", "beschreibung", "antworten": {…}}</ticket_vorschlag>
//   Lena (AUF):  <aufgabe_vorschlag>{"titel", "beschreibung", "fuer", "faellig", "prioritaet"}</aufgabe_vorschlag>
//   Lena (WICH): <wich_vorschlag>{"titel", "beschreibung", "prioritaet", "faellig", "unteraufgaben": […]}</wich_vorschlag>
// Der Chat zeigt den Text davor als Antwort und den Block als Karte mit „Ticket anlegen“.
// Die KI legt nie selbst etwas an – angelegt wird erst mit dem Klick der Person.
import { CATEGORIES, PRIORITIES } from "@/lib/tickets/types";
import { isAgentId, type AgentId } from "@/lib/ai/agents";

export const DRAFT_OPEN = "<ticket_vorschlag>";
const OPENERS = ["<ticket_vorschlag>", "<aufgabe_vorschlag>", "<wich_vorschlag>"];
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
  const cut = OPENERS.map((o) => raw.indexOf(o.slice(0, -1))).filter((i) => i >= 0);
  if (cut.length) return raw.slice(0, Math.min(...cut)).trimEnd();
  // angefangener Block am Ende zurückhalten ("<", "<ti", "<auf", …)
  for (let k = Math.min(raw.length, 19); k > 0; k--) {
    const tail = raw.slice(-k);
    if (OPENERS.some((o) => o.startsWith(tail))) return raw.slice(0, -k);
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

// ---------- Lena (WICH-8) ----------
export type TaskDraft = { title: string; description: string; for: string; due: string | null; priority: (typeof PRIORITIES)[number] };
export type WichDraft = { title: string; description: string; priority: (typeof PRIORITIES)[number]; due: string | null; subtasks: string[] };

function block(raw: string, tag: string): Record<string, unknown> | null {
  const open = `<${tag}>`;
  const a = raw.indexOf(open);
  const b = raw.indexOf(`</${tag}>`, a + open.length);
  if (a < 0 || b < 0) return null;
  try {
    const j = JSON.parse(raw.slice(a + open.length, b).trim());
    return j && typeof j === "object" ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null);

export function parseTaskDraft(raw: string): TaskDraft | null {
  const j = block(raw, "aufgabe_vorschlag");
  const title = j ? str(j.titel ?? j.title, 200) : "";
  if (!j || !title) return null;
  return {
    title,
    description: str(j.beschreibung ?? j.description, 10000),
    for: str(j.fuer ?? j.for, 120),
    due: isoDate(j.faellig ?? j.due),
    priority: oneOf(PRIORITIES, j.prioritaet ?? j.priority, "normal"),
  };
}

export function parseWichDraft(raw: string): WichDraft | null {
  const j = block(raw, "wich_vorschlag");
  const title = j ? str(j.titel ?? j.title, 200) : "";
  if (!j || !title) return null;
  const subs = Array.isArray(j.unteraufgaben ?? j.subtasks) ? ((j.unteraufgaben ?? j.subtasks) as unknown[]) : [];
  return {
    title,
    description: str(j.beschreibung ?? j.description, 10000),
    priority: oneOf(PRIORITIES, j.prioritaet ?? j.priority, "normal"),
    due: isoDate(j.faellig ?? j.due),
    subtasks: subs.map((x) => str(x, 200)).filter(Boolean).slice(0, 10),
  };
}
