// Vorschläge und Agent-Markierung aus einer KI-Antwort (WICH-6.2, WICH-6.7, WICH-8).
// Die KI hängt am Ende ihrer Antwort höchstens einen Block an:
//   Felix (IT):  <ticket_vorschlag>{"titel", "kategorie", "prioritaet", "beschreibung", "antworten": {…}}</ticket_vorschlag>
//   Lena (AUF):  <aufgabe_vorschlag>{"titel", "beschreibung", "fuer", "faellig", "prioritaet"}</aufgabe_vorschlag>
//   Lena (WICH): <wich_vorschlag>{"titel", "beschreibung", "prioritaet", "faellig", "pruefer", "beteiligte", "unteraufgaben": […]}</wich_vorschlag>
//   Lena (Ändern/Kommentar, jedes Ticket): <aenderung_vorschlag>{"ticket": "AUF-12", nur geänderte Felder …, "kommentar"}</aenderung_vorschlag>
// Der Chat zeigt den Text davor als Antwort und den Block als Karte mit „Ticket anlegen“.
// Die KI legt nie selbst etwas an – angelegt wird erst mit dem Klick der Person.
import { CATEGORIES, PRIORITIES, SEVERITIES, STATUSES } from "@/lib/tickets/types";
import { isAgentId, type AgentId } from "@/lib/ai/agents";

export const DRAFT_OPEN = "<ticket_vorschlag>";
const OPENERS = ["<ticket_vorschlag>", "<aufgabe_vorschlag>", "<wich_vorschlag>", "<aenderung_vorschlag>"];
const DRAFT_CLOSE = "</ticket_vorschlag>";
const WORK = ["ja", "eingeschraenkt", "nein"] as const;

export type TicketDraft = {
  kind: "it" | "bug"; // "bug" = Fehler in Wich Intern (BUG-x, 0045)
  title: string;
  category: (typeof CATEGORIES)[number];
  priority: (typeof PRIORITIES)[number];
  description: string;
  answers: {
    doing?: string;
    happened?: string;
    since?: string;
    work?: (typeof WORK)[number];
    expected?: string; // BUG
    steps?: string; // BUG
    severity?: (typeof SEVERITIES)[number]; // BUG
    page?: string; // BUG
  };
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneOf = <T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] =>
  (list as readonly string[]).includes(String(v)) ? (String(v) as T[number]) : fallback;

// JSON aus dem Block lesen – tolerant (Bug 30.11.2026: lange Vorschläge kamen als ungültiges JSON und die Karte fehlte):
// Code-Zaun ```json entfernen; Zeilenumbrüche und Tabs in Texten escapen; ein " mitten im Text (z. B. "Mein Tag")
// gilt als Zeichen, wenn danach nicht , : } ] oder das Ende kommt.
export function looseJson(text: string): Record<string, unknown> | null {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const ok = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
  try {
    return ok(JSON.parse(t));
  } catch {
    /* reparieren */
  }
  let out = "";
  let inStr = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (!inStr) {
      if (c === '"') inStr = true;
      out += c;
      continue;
    }
    if (c === "\\") {
      out += c + (t[i + 1] ?? "");
      i++;
    } else if (c === '"') {
      let k = i + 1;
      while (k < t.length && /\s/.test(t[k])) k++;
      if (k >= t.length || ",:}]".includes(t[k])) {
        inStr = false;
        out += c;
      } else out += '\\"';
    } else if (c === "\n") out += "\\n";
    else if (c === "\r") continue;
    else if (c === "\t") out += "\\t";
    else out += c;
  }
  try {
    return ok(JSON.parse(out));
  } catch {
    return null;
  }
}

// Welcher Agent antwortet? Die Antwort beginnt dann mit [[felix]] (WICH-6.7)
const AGENT_RE = /^\s*\[\[([a-z0-9_-]{1,40})\]\]\s*/;
export function agentOf(raw: string): AgentId | null {
  const m = AGENT_RE.exec(raw);
  return m && isAgentId(m[1]) ? m[1] : null;
}

// Sichtbarer Text: ohne Agent-Markierung und ohne Ticket-Block – auch während des Streamens,
// wenn erst "[[fe" oder "<ticket_vo" angekommen ist
// Antwort-Knöpfe unter einer Rückfrage (Wunsch Niclas, 01.12.2026): <auswahl>["Niclas Wich", "keine Prüfung"]</auswahl>
const CHOICE_OPEN = "<auswahl>";
const CHOICE_CLOSE = "</auswahl>";
export function parseChoices(raw: string): string[] {
  const a = raw.indexOf(CHOICE_OPEN);
  const b = raw.indexOf(CHOICE_CLOSE, a + CHOICE_OPEN.length);
  if (a < 0 || b < 0) return [];
  try {
    const v = JSON.parse(raw.slice(a + CHOICE_OPEN.length, b).trim());
    return Array.isArray(v)
      ? [...new Set(v.map((x) => (typeof x === "string" ? x.trim().slice(0, 80) : "")).filter(Boolean))].slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

export function visibleText(raw: string): string {
  const head = raw.trimStart();
  if (/^\[\[?[a-z0-9_-]{0,40}\]?$/.test(head)) return ""; // angefangene Markierung zurückhalten
  raw = raw.replace(AGENT_RE, "");
  const cut = [...OPENERS, CHOICE_OPEN].map((o) => raw.indexOf(o.slice(0, -1))).filter((i) => i >= 0);
  if (cut.length) return raw.slice(0, Math.min(...cut)).trimEnd();
  // angefangener Block am Ende zurückhalten ("<", "<ti", "<auf", …)
  for (let k = Math.min(raw.length, 19); k > 0; k--) {
    const tail = raw.slice(-k);
    if ([...OPENERS, CHOICE_OPEN].some((o) => o.startsWith(tail))) return raw.slice(0, -k);
  }
  return raw;
}

export function parseDraft(raw: string): TicketDraft | null {
  const a = raw.indexOf(DRAFT_OPEN);
  const b = raw.indexOf(DRAFT_CLOSE, a + DRAFT_OPEN.length);
  if (a < 0 || b < 0) return null;
  const j = looseJson(raw.slice(a + DRAFT_OPEN.length, b));
  if (!j) return null;
  const title = str(j.titel ?? j.title, 200);
  if (!title) return null;
  const ans = (j.antworten ?? j.answers ?? {}) as Record<string, unknown>;
  const art = String(j.art ?? j.kind ?? "").toLowerCase();
  return {
    kind: art === "fehler" || art === "bug" ? "bug" : "it",
    title,
    category: oneOf(CATEGORIES, j.kategorie ?? j.category, "sonstiges"),
    priority: oneOf(PRIORITIES, j.prioritaet ?? j.priority, "normal"),
    description: str(j.beschreibung ?? j.description, 10000),
    answers: {
      doing: str(ans.doing, 2000) || undefined,
      happened: str(ans.happened, 2000) || undefined,
      since: str(ans.since, 200) || undefined,
      work: (WORK as readonly string[]).includes(String(ans.work)) ? (String(ans.work) as TicketDraft["answers"]["work"]) : undefined,
      expected: str(ans.expected, 2000) || undefined,
      steps: str(ans.steps, 2000) || undefined,
      severity: (SEVERITIES as readonly string[]).includes(String(ans.severity)) ? (String(ans.severity) as TicketDraft["answers"]["severity"]) : undefined,
      page: str(ans.page, 200) || undefined,
    },
  };
}

// ---------- Lena (WICH-8) ----------
// pruefer/beteiligte: Namen, wie Lena sie verstanden hat – die Karte ordnet sie den Kolleg:innen zu
export type TaskDraft = { title: string; description: string; for: string; due: string | null; priority: (typeof PRIORITIES)[number]; reviewer: string; people: string[] };
// Unteraufgabe mit allen Feldern wie das Haupt-Ticket (Caleb 16.12.); pruefer/beteiligte als Namen
export type SubDraft = { title: string; description: string; priority: (typeof PRIORITIES)[number]; due: string | null; reviewer: string; people: string[] };
export type WichDraft = { title: string; description: string; priority: (typeof PRIORITIES)[number]; due: string | null; subtasks: SubDraft[]; reviewer: string; people: string[] };
// Änderung an einem vorhandenen Ticket: undefined = unverändert; due/reviewer "keine"/"keins" = entfernen
export type EditDraft = {
  ticket: string;
  status?: (typeof STATUSES)[number];
  priority?: (typeof PRIORITIES)[number];
  title?: string;
  description?: string;
  assignee?: string;
  reviewer?: string;
  due?: string | null;
  addPeople: string[];
  addSubtasks: string[]; // neue Unteraufgaben an einem vorhandenen Haupt-Ticket
  comment: string;
  solution?: string;
};

function block(raw: string, tag: string): Record<string, unknown> | null {
  const open = `<${tag}>`;
  const a = raw.indexOf(open);
  const b = raw.indexOf(`</${tag}>`, a + open.length);
  if (a < 0 || b < 0) return null;
  return looseJson(raw.slice(a + open.length, b));
}
const names = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 120)).filter(Boolean).slice(0, 20) : []);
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
    reviewer: str(j.pruefer ?? j.reviewer, 120),
    people: names(j.beteiligte ?? j.people),
  };
}

export function parseWichDraft(raw: string): WichDraft | null {
  const j = block(raw, "wich_vorschlag");
  const title = j ? str(j.titel ?? j.title, 200) : "";
  if (!j || !title) return null;
  const subs = Array.isArray(j.unteraufgaben ?? j.subtasks) ? ((j.unteraufgaben ?? j.subtasks) as unknown[]) : [];
  const priority = oneOf(PRIORITIES, j.prioritaet ?? j.priority, "normal");
  const people = names(j.beteiligte ?? j.people);
  // older answers: just a title per sub-task → the rest from the main ticket (priority, people)
  const sub = (x: unknown): SubDraft | null => {
    if (typeof x === "string") return str(x, 200) ? { title: str(x, 200), description: "", priority, due: null, reviewer: "", people } : null;
    if (!x || typeof x !== "object") return null;
    const o = x as Record<string, unknown>;
    const t = str(o.titel ?? o.title, 200);
    if (!t) return null;
    const ppl = names(o.beteiligte ?? o.people);
    return {
      title: t,
      description: str(o.beschreibung ?? o.description, 10000),
      priority: oneOf(PRIORITIES, o.prioritaet ?? o.priority, priority),
      due: isoDate(o.faellig ?? o.due),
      reviewer: str(o.pruefer ?? o.reviewer, 120),
      people: ppl.length ? ppl : people,
    };
  };
  return {
    title,
    description: str(j.beschreibung ?? j.description, 10000),
    priority,
    due: isoDate(j.faellig ?? j.due),
    subtasks: subs.map(sub).filter((x): x is SubDraft => x !== null).slice(0, 10),
    reviewer: str(j.pruefer ?? j.reviewer, 120),
    people,
  };
}

const KEY_RE = /^(WICH|IT|AUF|IDEE|BUG)-\d+(\.\d+)?$/;
const NONE = ["", "keine", "keiner", "keins", "niemand", "none", "null", "-", "–"];

export function parseEditDraft(raw: string): EditDraft | null {
  const j = block(raw, "aenderung_vorschlag");
  const ticket = j ? str(j.ticket, 20).toUpperCase() : "";
  if (!j || !KEY_RE.test(ticket)) return null;
  const has = (...k: string[]) => k.some((x) => x in j);
  const val = (...k: string[]) => j[k.find((x) => x in j)!];
  const dueRaw = has("faellig", "due") ? val("faellig", "due") : undefined;
  const d: EditDraft = {
    ticket,
    status: has("status") && (STATUSES as readonly string[]).includes(String(j.status)) ? (String(j.status) as EditDraft["status"]) : undefined,
    priority: has("prioritaet", "priority") && (PRIORITIES as readonly string[]).includes(String(val("prioritaet", "priority"))) ? (String(val("prioritaet", "priority")) as EditDraft["priority"]) : undefined,
    title: has("titel", "title") ? str(val("titel", "title"), 200) || undefined : undefined,
    description: has("beschreibung", "description") ? str(val("beschreibung", "description"), 10000) : undefined,
    assignee: has("zustaendig", "assignee") ? str(val("zustaendig", "assignee"), 120) || undefined : undefined,
    reviewer: has("pruefer", "reviewer") ? str(val("pruefer", "reviewer"), 120) : undefined,
    due: dueRaw === undefined ? undefined : isoDate(dueRaw) ?? (NONE.includes(String(dueRaw ?? "").trim().toLowerCase()) ? null : undefined),
    addPeople: names(j.beteiligte_hinzu ?? j.add_people),
    addSubtasks: Array.isArray(j.unteraufgaben_hinzu ?? j.add_subtasks)
      ? ((j.unteraufgaben_hinzu ?? j.add_subtasks) as unknown[]).map((x) => str(x, 200)).filter(Boolean).slice(0, 10)
      : [],
    comment: str(j.kommentar ?? j.comment, 10000),
    solution: has("loesung", "solution") ? str(val("loesung", "solution"), 4000) || undefined : undefined,
  };
  const changes = [d.status, d.priority, d.title, d.description, d.assignee, d.reviewer, d.due, d.solution].some((x) => x !== undefined);
  return changes || d.addPeople.length || d.addSubtasks.length || d.comment ? d : null;
}

// Agent einer Antwort: die Markierung [[lena]] – oder, wenn die KI sie vergessen hat, der Block (Bug 30.11.2026:
// ohne Markierung erschien Lenas Karte nicht, obwohl der Vorschlag da war)
export function agentOfTurn(raw: string): AgentId | null {
  const marked = agentOf(raw);
  if (marked) return marked;
  if (["<aufgabe_vorschlag>", "<wich_vorschlag>", "<aenderung_vorschlag>"].some((o) => raw.includes(o))) return "lena";
  if (raw.includes(DRAFT_OPEN)) return "felix";
  return null;
}

// Ein Block wurde begonnen, lässt sich aber nicht lesen (abgeschnitten oder kaputt) → Hinweis statt nichts
export function brokenDraft(raw: string): boolean {
  if (!OPENERS.some((o) => raw.includes(o))) return false;
  return !parseDraft(raw) && !parseTaskDraft(raw) && !parseWichDraft(raw) && !parseEditDraft(raw);
}

export const isNoneName = (v: string) => NONE.includes(v.trim().toLowerCase());
