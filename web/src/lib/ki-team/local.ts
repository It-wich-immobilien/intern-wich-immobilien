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

// „11 bereit · 5 später“ – bereit = Aufgaben aus der freigegebenen Liste (1–55)
// „ruht“ zählt extra (Greta Nr. 67, BUG-4): „1 bereit · 6 später · 1 ruht“
export function readyLater(nrs: number[], text: string, pausedText = "") {
  const mine = MARKETING_TASKS.filter((t) => nrs.includes(t.nr));
  const ready = mine.filter((t) => t.approved).length;
  const paused = mine.filter((t) => !t.approved && t.knowledgeState.startsWith("ruht")).length;
  const out = text.replace("{ready}", String(ready)).replace("{later}", String(mine.length - ready - paused));
  return paused && pausedText ? out + pausedText.replace("{n}", String(paused)) : out;
}

// Besonderer Stand einer späteren Aufgabe, z. B. „ruht: widerspricht dem Firmenwissen (FW 32)“ (BUG-4) – sonst null
export function pausedNote(state: string, lang: Lang): string | null {
  if (!state.startsWith("ruht")) return null;
  return lang === "en" ? state.replace(/^ruht:\s*widerspricht dem Firmenwissen/, "paused: contradicts company knowledge").replace(/^ruht/, "paused") : state;
}

export const blockLabel = (block: string, lang: Lang) => (lang === "en" ? BLOCKS_EN[block] ?? block : block);
