// What each side sees of a Frage, Info or Bitte (WICH-26.1) – the same as sicht() in the management's demo
// (Baupaket 7-vorfuehrung/quelle/3-seiten.js) and the button table in 3-knoepfe.md. No React here, the page renders it.
import type { Question } from "@/components/questions/types";

export type Side = "gf" | "it";
export type Art = "frage" | "info" | "aufgabe";
export type Mode =
  | "gf_frage" | "gf_wahl" | "gf_bitte" | "gf_aendern" | "gf_aendern_nur"
  | "seen" | "it_seen" | "it_book" | "it_kuend" | "it_zurueck"
  | "rf_wahl" | "rf_text" | "none"
  | "it_tag" | "it_antwort"
  | "nur_rueckfrage"
  | "it_klappt" | "it_lauf" | "it_spaet" // WICH-26.2 Teil B: „Klappt es morgen?“ (2-11), in Arbeit, überfällig (2-13)
  | "it_plan" | "gf_lauf" | "gf_frei"; // gf_frei: Baustein 6 (2-17 to 2-20) – Baustein 4: neu planen (2-14), die Geschäftsführung bei einer laufenden Aufgabe (2-21) // a finished question or info: only "Rückfrage" (Caleb 24.12., 0120) // WICH-26.2: IT & KI says a day for a task (2-05), answers the management's question (2-09)
export type View = {
  art: Art;
  kopf: string;
  kurz: string;
  facts: { name: string; wert: string; offen?: boolean }[];
  neukarte: { wer: Side; text: string; frage: string } | null;
  mode: Mode;
  choices: string[];
  withMe: boolean;
  eilig?: boolean; // a task with "Eilig, weil" shows "! Eilig" (2-03, 2-07)
};

export type ViewText = {
  art: Record<Art, string>;
  wer: Record<Side, string>;
  f: {
    vorschlag: string; liegtBei: string; offeneFrage: string; antwort: string; deineAntwort: string; dazu: string; grund: string;
    stand: string; gebucht: string; gekauft: string; am: string; gebuchtAm: string; gekauftAm: string; gekuendigtZum: string;
    liegtIT: string; itKuendigt: string; offen: string; bis?: string; uhr?: string;
  };
  // texts of a committed task (tage.ts, built by the page with today's date): "bis morgen, 18. Dezember", "Klappt es morgen?"
  task?: {
    untilLong: (iso: string, urgent: boolean) => string; question: (iso: string, urgent: boolean) => string;
    date: (iso: string, urgent: boolean) => string; clock: (iso: string) => string;
    zugesagt: string; fertig: string; spaet: string; verspaetet: string;
    // Baustein 4 (demo 3-seiten.js)
    wichtig: string; wichtigJa: string; wichtigDu: string; jetztWichtig: string; frueherGebraucht: string; schreibtDazu: string;
    neuerTag: string; dafuerSpaeter: string; erstAm: string; neuGeplant: string; keinTag: string;
    // Baustein 5 (2-17 to 2-19)
    istFertig: string; wo: string;
    // Baustein 6 (2-16)
    nichtFrei: string; fehltNoch: string; woranLag: string; neu: string;
  };
  kurzBeantwortet: string; kurzJetzt: string; anders: string; kuendigen: string; zurueckgeben: string; esGehtUm: string;
  liegtBeiKurz: string; ja: string; nein: string;
};

const one = <X,>(v: X | X[] | null | undefined): X | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
export const purchaseOf = (q: Question) => one(q.purchase);

// rule Z1 (1-speichern.md, "Wer dran ist") – the same as public.question_with
export function withWhom(q: Question): string | null {
  if (q.status === "erledigt") return null;
  if (q.followup_at) return q.followup_by === q.asked_by ? q.asked_to : q.asked_by;
  if (q.kind === "info") return q.asked_to;
  // a task (WICH-26.2) is with IT & KI; only "Zur Freigabe" is with the management (same as question_with in the database)
  if (q.kind === "aufgabe") return q.status === "zur_freigabe" ? q.asked_by : q.asked_to;
  if ((q.kind === "frage" || q.kind === "bitte") && q.status === "offen") return q.asked_to;
  return q.asked_by;
}

// which side someone is on for this item: in step 1 IT & KI asks, the management answers
export const sideOf = (q: Question, user: string | null): Side => (user && user === q.asked_to && q.kind !== "info" ? "gf" : q.kind === "info" ? (user === q.asked_by ? "it" : "gf") : "it");

// art (demo: art()): a Bitte shows as "Aufgabe" (+), a follow-up question as "Frage"
export const artOf = (q: Question): Art => (q.kind === "info" ? "info" : q.followup_at || q.kind === "frage" ? "frage" : "aufgabe");
export const ZEI: Record<Art, string> = { frage: "?", info: "i", aufgabe: "+" };

export function answerText(q: Pick<Question, "answer_kind" | "answer_text">, t: ViewText) {
  return q.answer_kind === "ja" || q.answer_kind === "ja_zusatz" ? t.ja : q.answer_kind === "nein" ? t.nein : (q.answer_text ?? "");
}

// mySide: the side of the person looking (from the role). Step 1 could read it from the row (IT & KI always asked);
// since step 2 the management writes too, so the page passes it.
export function view(q: Question, me: string, t: ViewText, fmtDate: (d: string) => string, changed: boolean, mySide?: Side): View {
  const w = withWhom(q);
  const m = w === me;
  const r: Side = mySide ?? (me === q.asked_to && q.kind !== "info" ? "gf" : me === q.asked_by ? "it" : "gf");
  const other: Side = r === "gf" ? "it" : "gf";
  const facts = [...(q.facts ?? [])].map((f) => ({ ...f, wert: f.wert || t.f.offen }));
  const buy = purchaseOf(q);
  const art = artOf(q);
  const wSide: Side = mySide ? (w === me ? r : other) : w === q.asked_to ? "gf" : "it";
  const v: View = { art, kopf: q.title, kurz: q.short_text, facts, neukarte: null, mode: "none", choices: [], withMe: m };
  const fb = q.followup_last;
  if (fb && m && fb.by !== me) v.neukarte = { wer: mySide ? other : fb.by === q.asked_to ? "gf" : "it", text: fb.text, frage: fb.frage };

  if (q.kind === "info") {
    if (m && q.status === "ungelesen") v.mode = "seen";
    else if (q.status === "erledigt" && me === q.asked_to) v.mode = "nur_rueckfrage";
    return v;
  }
  // an open Rückfrage
  if (q.followup_at) {
    if (!m) {
      v.kurz = t.liegtBeiKurz.replace("{wer}", t.wer[wSide]);
      v.facts = [{ name: t.f.offeneFrage, wert: q.followup_text ?? "" }, ...facts];
      return v;
    }
    v.kopf = q.followup_text ?? q.title;
    v.kurz = t.esGehtUm.replace("{t}", q.title);
    const vorschlag = q.followup_suggestion ? [{ name: t.f.vorschlag, wert: q.followup_suggestion }] : [];
    if (q.followup_choices?.length) {
      v.facts = vorschlag;
      v.mode = "rf_wahl";
      v.choices = q.followup_choices;
    } else {
      v.facts = vorschlag;
      v.mode = "rf_text";
    }
    v.neukarte = null;
    return v;
  }
  // a task (WICH-26.2): IT & KI says a day (2-05); afterwards "Bis …" stands in the details
  if (q.kind === "aufgabe") {
    v.eilig = !!q.urgent_reason;
    const k = t.task;
    const urgent = !!q.urgent_reason;
    // 2-21: the management at its own task that runs with IT & KI – „Wichtig“, „Früher nötig“
    const gfOwn = !m && r === "gf" && me === q.asked_by && !!k
      && ["wartet_auf_tag", "in_arbeit", "neu_planen", "ueberfaellig"].includes(q.status);
    if (gfOwn && k) {
      const fertig = q.status === "neu_planen" ? k.neuGeplant : q.status === "ueberfaellig" ? k.verspaetet
        : q.status === "wartet_auf_tag" || !q.due_at ? k.keinTag : k.untilLong(q.due_at, urgent);
      v.facts = [{ name: k.fertig, wert: fertig }, ...(q.important ? [{ name: k.wichtig, wert: k.wichtigDu }] : []), ...facts];
      v.mode = "gf_lauf";
      return v;
    }
    // 2-17 to 2-19: the finished work – „… ist fertig“, what is new, where (the buttons come with Baustein 6)
    if (k && q.status === "zur_freigabe" && q.done_text) {
      v.kopf = k.istFertig.replace("{t}", q.title);
      v.kurz = q.done_text;
      v.facts = [...(q.show_where ? [{ name: k.wo, wert: q.show_where }] : []), ...(m ? [] : [{ name: t.f.liegtBei, wert: t.wer[wSide] }])];
      if (m) v.mode = "gf_frei";
      return v;
    }
    // 2-16: back from the management – „Noch nicht freigegeben.“, „Fehlt noch“, „Wo“, then the day again
    if (k && q.status === "wartet_auf_tag" && q.return_text) {
      v.kurz = k.nichtFrei;
      v.facts = [{ name: k.fehltNoch, wert: q.return_text }, ...(q.show_where ? [{ name: k.wo, wert: q.show_where }] : []),
        ...(m ? [] : [{ name: t.f.liegtBei, wert: t.wer[wSide] }])];
      if (m) v.mode = "it_tag";
      return v;
    }
    if (q.status === "wartet_auf_tag") {
      if (m) v.mode = "it_tag";
      else v.facts = [{ name: t.f.liegtBei, wert: t.wer[wSide] }, ...facts];
      return v;
    }
    // 2-14: „Jetzt wichtig.“ / „Wird früher gebraucht.“ with the plan
    if (k && m && q.status === "neu_planen" && q.plan?.length) {
      v.kurz = q.earlier_text ? k.frueherGebraucht : k.jetztWichtig;
      v.facts = [
        ...(q.earlier_text ? [{ name: k.schreibtDazu, wert: q.earlier_text }] : []),
        ...q.plan.map((z, i) => i === 0
          ? { name: k.neuerTag, wert: k.date(`${z.day}T12:00:00Z`, false) }
          : { name: k.dafuerSpaeter, wert: k.erstAm.replace("{t}", z.title).replace("{d}", k.date(`${z.day}T12:00:00Z`, false)) }),
      ];
      v.mode = "it_plan";
      return v;
    }
    const wichtigF = q.important && k ? [{ name: k.wichtig, wert: k.wichtigJa }] : [];
    // the demo (3-seiten.js): IT & KI sees „Zugesagt“, the management „Fertig“
    if (k && q.due_at && (q.status === "in_arbeit" || q.status === "ueberfaellig")) {
      if (m && q.status === "ueberfaellig") { // 2-13
        v.kurz = k.spaet.replace("{u}", q.reply_by ? k.clock(q.reply_by) : "");
        v.facts = [{ name: k.zugesagt, wert: k.date(q.due_at, urgent) }, ...facts];
        v.mode = "it_spaet";
        return v;
      }
      if (m && q.check_state === "gefragt") { // 2-11
        v.kopf = k.question(q.due_at, urgent);
        v.kurz = q.title;
        v.facts = [{ name: k.zugesagt, wert: k.untilLong(q.due_at, urgent) }];
        v.mode = "it_klappt";
        return v;
      }
      if (m) {
        v.facts = [{ name: k.zugesagt, wert: k.untilLong(q.due_at, urgent) }, ...wichtigF, ...facts];
        v.mode = "it_lauf";
        return v;
      }
      v.facts = [{ name: k.fertig, wert: q.status === "ueberfaellig" ? k.verspaetet : k.untilLong(q.due_at, urgent) }, ...facts];
      return v;
    }
    if (q.due_at) {
      const hour = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(new Date(q.due_at));
      v.facts = [{ name: t.f.bis ?? "Bis", wert: fmtDate(q.due_at) + (q.urgent_reason && t.f.uhr ? `, ${t.f.uhr.replace("{h}", hour)}` : "") }, ...facts];
    }
    return v;
  }
  // 2-09: a question of the management to IT & KI – answered with a text, or a Rückfrage
  if (q.kind === "frage" && q.status === "offen" && m && r === "it") {
    v.mode = "it_antwort";
    return v;
  }
  if (q.status === "offen") {
    if (!m) {
      v.facts = [{ name: t.f.liegtBei, wert: t.wer[wSide] }, ...facts];
      return v;
    }
    if (q.kind === "bitte") {
      v.mode = "gf_bitte";
      return v;
    }
    if (q.suggestion) v.facts = [{ name: t.f.vorschlag, wert: q.suggestion }, ...facts];
    v.mode = q.choices?.length ? "gf_wahl" : "gf_frage";
    v.choices = q.choices ?? [];
    return v;
  }
  const antw = answerText(q, t) + (q.answered_at ? t.f.am.replace("{d}", fmtDate(q.answered_at)) : "");
  const zusatz = q.answer_kind === "ja_zusatz" || q.answer_kind === "nein" ? q.answer_text : null;
  const zusatzF = zusatz ? [{ name: q.answer_kind === "nein" ? t.f.grund : t.f.dazu, wert: zusatz }] : [];
  if (q.status === "erledigt") {
    if (q.kind === "bitte") return v;
    const stand = buy?.booked_at
      ? [{ name: t.f.stand, wert: (buy.recurring ? t.f.gebuchtAm : t.f.gekauftAm).replace("{d}", fmtDate(buy.booked_at))
          + (buy.ends_on ? t.f.gekuendigtZum.replace("{d}", fmtDate(buy.ends_on)) : "") }]
      : [];
    v.facts = [...facts, ...(q.answer_kind ? [{ name: r === "it" ? t.f.antwort : t.f.deineAntwort, wert: antw }] : []), ...zusatzF, ...stand];
    if (r === "gf" && me === q.asked_to && q.answer_kind) v.mode = "gf_aendern_nur";
    else if (q.kind === "frage" && q.answer_kind) v.mode = "nur_rueckfrage";
    return v;
  }
  // beantwortet or rueckgaengig_machen: with IT & KI
  if (r === "gf") {
    v.facts = [...facts, { name: t.f.deineAntwort, wert: antw }, ...zusatzF,
      { name: t.f.stand, wert: q.status === "rueckgaengig_machen" ? t.f.itKuendigt : t.f.liegtIT }];
    v.mode = "gf_aendern";
    return v;
  }
  if (q.status === "rueckgaengig_machen" && buy) {
    v.kopf = (buy.recurring ? t.kuendigen : t.zurueckgeben).replace("{w}", buy.what);
    v.kurz = t.kurzJetzt.replace("{a}", t.nein);
    v.facts = [...zusatzF.map((f) => ({ ...f, name: t.f.grund })),
      ...(buy.booked_at ? [{ name: buy.recurring ? t.f.gebucht : t.f.gekauft, wert: t.f.am.replace(", ", "").replace("{d}", fmtDate(buy.booked_at)) }] : [])];
    v.mode = buy.recurring ? "it_kuend" : "it_zurueck";
    return v;
  }
  v.kurz = changed
    ? t.kurzJetzt.replace("{a}", q.answer_kind === "nein" ? t.nein : q.answer_kind === "auswahl" ? t.anders : t.ja)
    : t.kurzBeantwortet;
  v.facts = [{ name: t.f.antwort, wert: answerText(q, t) }, ...zusatzF, ...facts.filter((f) => f.name === "Kosten")];
  v.mode = buy && buy.status === "genehmigt" && (q.answer_kind === "ja" || q.answer_kind === "ja_zusatz") ? "it_book" : "it_seen";
  return v;
}

// demo: seitW – " · Seit gestern", older " · Seit 14. Dezember", today nothing
export function sinceText(withSince: string, now: Date, yesterday: string, since: string, fmtDate: (d: string) => string) {
  const day = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const a = new Date(`${day(new Date(withSince))}T00:00:00Z`).getTime();
  const b = new Date(`${day(now)}T00:00:00Z`).getTime();
  const n = Math.round((b - a) / 86_400_000);
  return n === 1 ? yesterday : n > 1 ? since.replace("{d}", fmtDate(withSince)) : "";
}
