// Profil eines KI-Agenten als Text für die KI (WICH-6.7): wer er ist, was er kann, was nicht.
// Aus denselben Texten wie die Profilseite (i18n/messages → agents.<id>), damit Seite und Agent dasselbe sagen.
import de from "@/i18n/messages/de.json";
import en from "@/i18n/messages/en.json";
import { AGENTS, type AgentId } from "@/lib/ai/agents";

export function agentProfileText(id: AgentId, lang: "de" | "en") {
  const a = AGENTS[id];
  const t = (lang === "en" ? en : de).agents[id];
  return [
    `Name: ${a.name} (KI-Agent, kein Mensch; Porträt ist KI-generiert)`,
    `Aufgabe: ${t.role}`,
    `Im Einsatz seit: ${a.since}`,
    `Beschreibung: ${t.about}`,
    `Das kann ${a.name}:`,
    ...t.skills.map((s) => `- ${s}`),
    `Das macht ${a.name} nicht:`,
    ...t.limits.map((s) => `- ${s}`),
    `So erreicht man ${a.name}: ${t.howToText}`,
  ].join("\n");
}
