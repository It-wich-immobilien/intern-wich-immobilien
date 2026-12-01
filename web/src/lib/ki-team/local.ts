// KI-Team Marketing in der Sprache der Ansicht (WICH-7.2): Deutsch = Original von Niclas (marketing.ts),
// Englisch = Übersetzung (marketing.en.ts). Fehlt eine Übersetzung, bleibt der deutsche Text stehen.
// Der Bereich (block) bleibt intern deutsch (Filter in der Adresse) – angezeigt wird blockLabel().
import { MARKETING_TASKS, MARKETING_TEAM, type TeamAssistant, type TeamTask } from "./marketing";
import { BLOCKS_EN, TASKS_EN, TEAM_EN } from "./marketing.en";

type Lang = "de" | "en" | string;

export function localTeam(lang: Lang): TeamAssistant[] {
  if (lang !== "en") return MARKETING_TEAM;
  return MARKETING_TEAM.map((a) => ({ ...a, ...(TEAM_EN[a.id] ?? {}) }));
}

export function localAssistant(id: string, lang: Lang): TeamAssistant | null {
  return localTeam(lang).find((a) => a.id === id) ?? null;
}

export function localTasks(lang: Lang): TeamTask[] {
  if (lang !== "en") return MARKETING_TASKS;
  return MARKETING_TASKS.map((t) => {
    const en = TASKS_EN[t.nr];
    return en ? { ...t, name: en[0], text: en[1] } : t;
  });
}

export const blockLabel = (block: string, lang: Lang) => (lang === "en" ? BLOCKS_EN[block] ?? block : block);
