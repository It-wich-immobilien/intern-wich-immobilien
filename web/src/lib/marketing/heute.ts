// Marketing "Heute" (WICH-7.8, after Niclas's Fassung 6, page "Heute"): everything that needs the logged-in person
// today, in ONE list, biggest impact first. Built so that WICH-11 (personal start dashboard for everyone) can reuse
// the list later: ladeHeute() returns plain items (kind, title, sentence, link, due date, impact, minutes).
//
// Where the items come from (all real data, nothing invented):
//   AI team tickets (it_tickets with team_task): approvals for me, questions for me, "für dich umzusetzen"
//   Human tasks started from "Vorschläge aus den Zahlen" and assigned to me (marketing_heute_basis, 0080)
//   Suggestions that are housekeeping: data missing (red alert at the top), campaigns without category / district
// Impact and minutes per kind: table marketing_hebel (0080), Niclas's proposal, editable by admins.
import { createClient } from "@/lib/supabase/server";
import type { Locale, Messages } from "@/i18n/config";
import { agentName, routeTask } from "@/lib/ki-team/route";
import { TASKS_EN } from "@/lib/ki-team/marketing.en";
import { agentLabel } from "@/lib/ai/agents";
import { vorschlagFill, type Vorschlag, type VorschlaegeAntwort } from "@/lib/marketing/vorschlagText";

export const HEUTE_ARTEN = ["antwort", "freigabe", "entscheidung", "umsetzen", "bericht", "aufgabe", "zuordnen", "luecke"] as const;
export type HeuteArt = (typeof HEUTE_ARTEN)[number];
export type Hebel = Record<HeuteArt, { stufe: number; minuten: number; vs: number; vm: number; sort: number; geaendert_am: string | null }>;

export type HeuteAufgabe = {
  id: string;
  art: HeuteArt;
  titel: string;
  satz: string;
  href: string;
  ticket: string | null;
  faellig: string | null; // date (YYYY-MM-DD), only tasks with a due date
  seit: string; // since when it waits (oldest first when impact and due date are equal)
  stufe: number;
  minuten: number;
  vorschlag?: Vorschlag; // the red alerts are started like a suggestion
};

export type Heute = {
  aufgaben: HeuteAufgabe[]; // sorted: biggest impact first
  warnungen: HeuteAufgabe[]; // red, always on top
  erledigtHeute: number;
  hebel: Hebel;
  laeuft: { ki: number; kollegen: number; agenten: string[] };
  fehler: string | null;
};

export type Row = {
  id: string;
  key: string;
  title: string;
  team_task: number;
  route_step: "ki" | "pruefung" | "freigabe" | "umsetzen" | "erledigt";
  route_writer: string | null;
  route_checker: string | null;
  route_details: Record<string, unknown>;
  route_waiting: string | null;
  route_question: string | null;
  route_approver: string | null;
  assignee: string | null;
  updated_at: string;
};
type Basis = {
  hebel: Hebel;
  erledigt_heute: number;
  aufgaben: { id: string; key: string; title: string; due_date: string | null; updated_at: string }[];
};

export const COLS = "id, key, title, team_task, route_step, route_writer, route_checker, route_details, route_waiting, route_question, route_approver, assignee, updated_at";

// today in Berlin as YYYY-MM-DD (due dates are plain dates)
export function heuteDatum() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}

// Fassung 6: biggest impact first; equal impact → what is due first (overdue, today, later, none),
// then the fixed order of the kinds (answers before approvals …), then what waits longest.
export function sortiere(l: HeuteAufgabe[], hebel: Hebel) {
  return [...l].sort(
    (a, b) =>
      b.stufe - a.stufe ||
      (a.faellig ?? "9999-12-31").localeCompare(b.faellig ?? "9999-12-31") ||
      (hebel[a.art]?.sort ?? 9) - (hebel[b.art]?.sort ?? 9) ||
      a.seit.localeCompare(b.seit),
  );
}

// Zeit-Wahl (Fassung 6): take the tasks in order and keep those that still fit into the minutes left
export function passend(l: HeuteAufgabe[], minuten: number) {
  let rest = minuten;
  return l.filter((x) => {
    if (x.minuten <= rest) {
      rest -= x.minuten;
      return true;
    }
    return false;
  });
}

type TitelRow = Pick<Row, "title" | "team_task" | "route_details">;

// Title of an AI team ticket for lists: task name + form values; Anton's ad review = task + scope;
// the decision ticket (task 14) keeps its own title. Shared by "Heute" and "Plan".
export function aiTitel(t: Messages, locale: Locale) {
  const en = locale === "en";
  const taskName = (nr: number) => (en ? TASKS_EN[nr]?.[0] : null) ?? routeTask(nr)?.name ?? `#${nr}`;
  // short description of an AI ticket: the decision ticket keeps its title, the others show the form values.
  // Tasks started from Anton's cards (WICH-7.9) carry the whole ad text in their details → they keep their title too.
  const fromAnton = (x: TitelRow) => Object.keys(x.route_details ?? {}).some((k) => k.startsWith("Auftrag (angenommen"));
  const MAX = 140; // a list line, not the brief
  const cut = (v: string) => (v.length > MAX ? `${v.slice(0, MAX - 1).trimEnd()}…` : v);
  const details = (x: TitelRow) =>
    x.team_task === 14 || fromAnton(x)
      ? x.title
      : cut(
          Object.entries(x.route_details ?? {})
            .filter(([k, v]) => typeof v === "string" && !k.startsWith("pending_"))
            .map(([, v]) => v as string)
            .join(" · "),
        );
  const scopes = t.kennzahlen.ads.scopes as Record<string, { label: string }>;
  const titel = (x: TitelRow) => {
    // Anton's ad review: the brief is long German text – show the task name and the chosen scope instead
    if (x.team_task === 9) {
      const u = String(x.route_details?.umfang ?? "");
      return scopes[u]?.label ? `${taskName(9)}: ${scopes[u].label}` : taskName(9);
    }
    const d = details(x);
    return x.team_task === 14 || fromAnton(x) ? d : d ? `${taskName(x.team_task)}: ${d}` : taskName(x.team_task);
  };
  return titel;
}

export async function ladeHeute({ viewerId, t, locale }: { viewerId: string; t: Messages; locale: Locale }): Promise<Heute> {
  const th = t.marketing_heute;
  const supabase = await createClient();
  const [{ data: rows, error: e1 }, { data: basis, error: e2 }, { data: vor, error: e3 }] = await Promise.all([
    supabase
      .from("it_tickets")
      .select(COLS)
      .not("team_task", "is", null)
      .is("deleted_at", null)
      .is("parent_id", null)
      .neq("route_step", "erledigt")
      .order("updated_at", { ascending: true })
      .limit(300),
    supabase.rpc("marketing_heute_basis"),
    supabase.rpc("kennzahlen_vorschlaege"),
  ]);
  const b = (basis ?? { hebel: {}, erledigt_heute: 0, aufgaben: [] }) as Basis;
  const hebel = b.hebel;
  const h = (art: HeuteArt) => hebel[art] ?? { stufe: 2, minuten: 5 };
  const item = (x: Omit<HeuteAufgabe, "stufe" | "minuten">): HeuteAufgabe => ({ ...x, stufe: h(x.art).stufe, minuten: h(x.art).minuten });

  const titel = aiTitel(t, locale);
  const teamLink = (x: Row) => `/marketing?tab=team#t-${x.key}`;

  const aufgaben: HeuteAufgabe[] = [];
  let ki = 0;
  let kollegen = 0;
  const agenten = new Set<string>();
  for (const x of (rows ?? []) as Row[]) {
    if (x.route_waiting && x.assignee === viewerId) {
      const q = (x.route_question ?? "").replace(/\s+/g, " ").trim();
      aufgaben.push(item({ id: x.id, art: "antwort", titel: titel(x), satz: q ? (q.length > 180 ? `${q.slice(0, 177)}…` : q) : th.arten.antwort.satz, href: teamLink(x), ticket: x.key, faellig: null, seit: x.updated_at }));
    } else if (x.route_step === "freigabe" && !x.route_waiting && x.route_approver === viewerId) {
      const art: HeuteArt = x.team_task === 14 ? "entscheidung" : x.team_task === 9 ? "bericht" : "freigabe";
      aufgaben.push(item({ id: x.id, art, titel: titel(x), satz: th.arten[art].satz, href: teamLink(x), ticket: x.key, faellig: null, seit: x.updated_at }));
    } else if (x.route_step === "umsetzen" && x.assignee === viewerId) {
      aufgaben.push(item({ id: x.id, art: "umsetzen", titel: titel(x), satz: th.arten.umsetzen.satz, href: teamLink(x), ticket: x.key, faellig: null, seit: x.updated_at }));
    } else if ((x.route_step === "ki" || x.route_step === "pruefung") && !x.route_waiting) {
      ki += 1;
      const a = x.route_step === "ki" ? x.route_writer : x.route_checker;
      if (a) agenten.add(agentLabel({ name: agentName(a) ?? a }));
    } else {
      kollegen += 1; // approval, answer or implementation with someone else
    }
  }

  for (const x of b.aufgaben ?? []) {
    aufgaben.push(item({ id: x.id, art: "aufgabe", titel: x.title, satz: th.arten.aufgabe.satz, href: `/tickets/${x.key}`, ticket: x.key, faellig: x.due_date, seit: x.updated_at }));
  }

  // housekeeping from the suggestions: missing data = red alert, campaigns to assign = task
  const warnungen: HeuteAufgabe[] = [];
  const fill = vorschlagFill(t, locale);
  const tv = t.kennzahlen.vorschlaege;
  for (const v of ((vor as VorschlaegeAntwort | null)?.vorschlaege ?? []) as Vorschlag[]) {
    if (v.regel === "luecke") {
      warnungen.push(item({ id: v.id, art: "luecke", titel: fill(tv.rules.luecke.titel, v.z), satz: fill(tv.rules.luecke.satz, v.z), href: "/marketing?tab=kennzahlen#vorschlaege", ticket: null, faellig: null, seit: "", vorschlag: v }));
    } else if (v.regel === "kategorie" || v.regel === "landkreis") {
      aufgaben.push(item({
        id: v.id,
        art: "zuordnen",
        titel: fill(tv.rules[v.regel].titel, v.z),
        satz: fill(tv.rules[v.regel].satz, v.z),
        href: `/marketing?tab=kennzahlen&zuordnen=${v.regel === "kategorie" ? "kat#kategorien" : "lk#landkreise"}`,
        ticket: null,
        faellig: null,
        seit: "",
      }));
    }
  }

  return {
    aufgaben: sortiere(aufgaben, hebel),
    warnungen,
    erledigtHeute: Number(b.erledigt_heute ?? 0),
    hebel,
    laeuft: { ki, kollegen, agenten: [...agenten] },
    fehler: e1?.message ?? e2?.message ?? e3?.message ?? null,
  };
}
