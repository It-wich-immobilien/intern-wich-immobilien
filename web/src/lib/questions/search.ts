// "Suchen" (WICH-26, Baupaket Schritt 4, 4-11 bis 4-14, Regel O6), built early on Caleb's wish (17.12.).
// Same way as the demo (finde() and satz() in 3-seiten.js / 1-olivia.js): words of the question are matched against
// tickets, questions and rules; the answer sentence is built from the data. Nothing goes to the AI, nothing is guessed.
import type { Question } from "@/components/questions/types";

export type Ticket = { id: string; key: string; title: string; description: string; status: string; created_at: string; done_at: string | null };
export type Rule = { text: string };
export type Hit =
  | { kind: "frage"; q: Question; n: number; at: string }
  | { kind: "ticket"; t: Ticket; n: number; at: string };

// words that say nothing about the subject (demo: FUELL)
const FILL = /^(was|wo|wer|wann|wie|warum|wieso|welche[rsn]?|habe?|hab|ich|du|wir|der|die|das|den|dem|ein|eine[rnms]?|und|oder|zu[mr]?|für|von|mit|im|in|am|an|auf|ist|sind|war|hat|haben|gesagt|geantwortet|entschieden|kann|können|liegt|liegen|noch|mal|es|da|bitte|geld|viel|eigentlich|nicht|mehr|uns|mein[e]?|dazu|über|neue[rsn]?|gibt|geht|meine[nr]?|fertig|wird|bis)$/;
// same thing, other word (demo: GLEICH)
const SAME: Record<string, string> = {
  monitor: "bildschirm", toner: "farbpatrone", patrone: "farbpatrone", cloud: "speicher", backup: "sicherung",
  telefonnummern: "nummern", passwort: "passwörter", passwortprogramm: "passwörter", stick: "usb-stick", drucken: "drucker",
  haus: "häuser", online: "häuser online",
};
const stem = (y: string) => (y.length > 5 ? y.replace(/(en|er|es|e|s|n)$/, "") : y);
export const wordsOf = (q: string) =>
  q.toLowerCase().replace(/[^a-zäöüß0-9€@\s-]/g, " ").split(/\s+/).filter((x) => x.length > 1 && !FILL.test(x));

const factText = (q: Question) => ((q.facts ?? []) as { name?: string; wert?: string }[]).map((f) => `${f.name ?? ""} ${f.wert ?? ""}`).join(" ");
const allOfQuestion = (q: Question) =>
  [q.title, q.short_text, q.answer_text, factText(q)].filter(Boolean).join(" ").toLowerCase();

export function find(query: string, questions: Question[], tickets: Ticket[]): Hit[] {
  const w = wordsOf(query);
  if (!w.length) return [];
  const said = /gesagt|geantwortet|entschieden/i.test(query);
  const score = (head: string, all: string) => {
    let n = 0;
    for (const x of w) {
      const s = stem(SAME[x] ?? x);
      if (head.includes(s)) n += 3;
      else if (all.includes(s)) n += 1;
    }
    return n;
  };
  const hits: Hit[] = [];
  for (const q of questions) {
    let n = score(q.title.toLowerCase(), allOfQuestion(q));
    if (n && said && q.answer_kind) n += 1;
    if (n) hits.push({ kind: "frage", q, n, at: q.created_at });
  }
  for (const t of tickets) {
    const n = score(t.title.toLowerCase(), `${t.title} ${t.description}`.toLowerCase());
    if (n) hits.push({ kind: "ticket", t, n, at: t.created_at });
  }
  return hits.sort((a, b) => b.n - a.n || b.at.localeCompare(a.at));
}

// demo: a rule answers when no ticket fits well
export function ruleFor(query: string, rules: Rule[]): Rule | undefined {
  const w = query.toLowerCase().replace(/[^a-zäöüß@\s-]/g, " ").split(/\s+/).filter((x) => x.length > 4 && !FILL.test(x));
  return rules.find((r) => w.some((y) => r.text.toLowerCase().includes(y.replace(/(en|er|e|n)$/, ""))));
}

export type SentenceT = {
  du: string; gf: string; amD: string; gesagt: string; geantwortet: string; vorher: string; dazu: string; offen: string; dir: string;
  bitteFertig: string; fertigSeit: string; nochNicht: string; ja: string; nein: string; wer: { gf: string; it: string };
  kuendigen: string; gekuendigt: string; gebucht: string; gekauft: string;
};
const noEnd = (s: string) => s.replace(/[.!?]+$/, "");
const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;

// one sentence from the data (demo: satz())
export function sentence(h: Hit, me: string, isGf: boolean, t: SentenceT, fmt: (d: string) => string, withWhom: (q: Question) => string | null): string {
  if (h.kind === "ticket") {
    const x = h.t;
    return x.status === "erledigt" && x.done_at
      ? t.fertigSeit.replace("{t}", x.title).replace("{d}", fmt(x.done_at))
      : t.nochNicht.replace("{t}", x.title);
  }
  const q = h.q;
  const who = isGf ? t.du : t.gf;
  if (q.kind === "info") return `${noEnd(q.title)}, ${t.amD.replace("{d}", fmt(q.created_at))}. ${q.short_text ?? ""}`.trim();
  if (q.kind === "bitte") return q.status === "erledigt" ? t.bitteFertig.replace("{t}", q.title) : openText();
  if (q.answer_kind && q.answered_at) {
    const d = fmt(q.answered_at);
    const jn = q.answer_kind === "ja" || q.answer_kind === "ja_zusatz" || q.answer_kind === "nein";
    const what = jn ? (q.answer_kind === "nein" ? t.nein : t.ja) : noEnd(q.answer_text ?? "");
    let s = who + (jn ? t.gesagt : t.geantwortet).replace("{d}", d).replace("{a}", what);
    // demo: what happened with the purchase after the answer
    const p = Array.isArray(q.purchase) ? q.purchase[0] : q.purchase;
    if (q.status === "rueckgaengig_machen") s += " " + t.kuendigen;
    else if (p?.ends_on) s += " " + t.gekuendigt.replace("{d}", fmt(p.ends_on));
    else if (p?.booked_at)
      s += " " + (p.recurring ? t.gebucht.replace("{e}", eur(p.amount)) : t.gekauft).replace("{d}", fmt(p.booked_at));
    if (jn && q.answer_text) s += " " + t.dazu.replace("{z}", noEnd(q.answer_text));
    return s;
  }
  return openText();
  function openText() {
    const w = withWhom(q);
    const at = w === me ? t.dir : w === q.asked_to ? t.wer.gf : t.wer.it;
    return t.offen.replace("{wer}", at);
  }
}
