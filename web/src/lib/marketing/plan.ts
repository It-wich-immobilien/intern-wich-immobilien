// Marketing "Plan" (WICH-7.8, after Niclas's Fassung 6, module "Plan"): all open marketing work, with who it is
// waiting for and since when. Used by Plan › Woche (by due date, Monday to Friday) and Plan › Wo es hängt (per person
// and per AI assistant). Real data only:
//   AI team tickets (it_tickets with team_task, step not "erledigt") – waiting for the AI (writing / checking),
//     for the approver (approval), or for the assignee (answer a question / implement)
//   human tasks started from "Vorschläge aus den Zahlen" (all assignees) – waiting for the assignee
// "Since when": last step change of an AI ticket (migration 0082), otherwise the last update of the task.
import { createClient } from "@/lib/supabase/server";
import type { Locale, Messages } from "@/i18n/config";
import { agentName } from "@/lib/ki-team/route";
import { MARKETING_TEAM } from "@/lib/ki-team/marketing";
import { aiTitel, COLS, type Row } from "@/lib/marketing/heute";

export type Schritt = "ki" | "pruefung" | "freigabe" | "antwort" | "umsetzen" | "aufgabe";
export type PlanEintrag = {
  id: string;
  key: string;
  titel: string;
  href: string;
  faellig: string | null; // YYYY-MM-DD
  seit: string; // ISO timestamp: in this step since
  schritt: Schritt;
  wartetAuf: { art: "ki" | "person"; id: string };
};
export type Plan = {
  eintraege: PlanEintrag[];
  namen: Record<string, string>; // person id → full name
  agenten: Record<string, { name: string; avatar: string | null }>;
  fehler: string | null;
};

type Basis = {
  aufgaben: { id: string; key: string; title: string; due_date: string | null; assignee: string | null; created_at: string; updated_at: string }[];
  seit: Record<string, string>;
};

export async function ladePlan({ t, locale }: { t: Messages; locale: Locale }): Promise<Plan> {
  const supabase = await createClient();
  const [{ data: rows, error: e1 }, { data: basis, error: e2 }] = await Promise.all([
    supabase
      .from("it_tickets")
      .select(`${COLS}, due_date, created_at`)
      .not("team_task", "is", null)
      .is("deleted_at", null)
      .is("parent_id", null)
      .neq("route_step", "erledigt")
      .limit(500),
    supabase.rpc("marketing_plan_basis"),
  ]);
  const b = (basis ?? { aufgaben: [], seit: {} }) as Basis;
  const titel = aiTitel(t, locale);
  const eintraege: PlanEintrag[] = [];
  const agenten: Plan["agenten"] = {};

  for (const x of (rows ?? []) as unknown as (Row & { due_date: string | null; created_at: string })[]) {
    const seit = b.seit?.[x.id] ?? x.created_at ?? x.updated_at;
    const base = { id: x.id, key: x.key, titel: titel(x), href: `/marketing?tab=team#t-${x.key}`, faellig: x.due_date, seit };
    let schritt: Schritt;
    let wartetAuf: PlanEintrag["wartetAuf"];
    if (x.route_waiting) {
      schritt = "antwort";
      wartetAuf = { art: "person", id: x.assignee ?? "" };
    } else if (x.route_step === "ki" || x.route_step === "pruefung") {
      schritt = x.route_step;
      const a = (x.route_step === "ki" ? x.route_writer : x.route_checker) ?? "";
      wartetAuf = { art: "ki", id: a };
      if (a && !agenten[a]) agenten[a] = { name: agentName(a) ?? a, avatar: MARKETING_TEAM.find((m) => m.id === a)?.avatar ?? null };
    } else if (x.route_step === "freigabe") {
      schritt = "freigabe";
      wartetAuf = { art: "person", id: x.route_approver ?? "" };
    } else {
      schritt = "umsetzen";
      wartetAuf = { art: "person", id: x.assignee ?? "" };
    }
    eintraege.push({ ...base, schritt, wartetAuf });
  }
  for (const x of b.aufgaben ?? []) {
    eintraege.push({
      id: x.id,
      key: x.key,
      titel: x.title,
      href: `/tickets/${x.key}`,
      faellig: x.due_date,
      seit: x.updated_at ?? x.created_at,
      schritt: "aufgabe",
      wartetAuf: { art: "person", id: x.assignee ?? "" },
    });
  }

  // names of the people the work is waiting for
  const ids = [...new Set(eintraege.filter((e) => e.wartetAuf.art === "person" && e.wartetAuf.id).map((e) => e.wartetAuf.id))];
  const namen: Record<string, string> = {};
  if (ids.length) {
    const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
    for (const p of (data ?? []) as { id: string; full_name: string | null; email: string | null }[]) namen[p.id] = p.full_name || p.email || "–";
  }
  return { eintraege, namen, agenten, fehler: e1?.message ?? e2?.message ?? null };
}

// --- dates (due dates are plain dates; the week is Monday to Friday in Berlin) ---
const d2s = (d: Date) => d.toISOString().slice(0, 10);
export function addTage(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d2s(d);
}
// Monday of the week of `iso`, moved by `wochen` weeks
export function montag(iso: string, wochen = 0) {
  const d = new Date(`${iso}T12:00:00Z`);
  const dow = d.getUTCDay() || 7; // Monday 1 … Sunday 7
  return addTage(iso, 1 - dow + wochen * 7);
}

// waiting time in hours (for the traffic light) and as text
export function stunden(seit: string, jetzt = Date.now()) {
  return Math.max(0, (jetzt - new Date(seit).getTime()) / 3_600_000);
}
