// Profil eines KI-Assistenten als Text für die KI (WICH-6.7): wer er ist, was er kann, was nicht.
// Aus denselben Texten wie die Profilseite (i18n/messages → agents.<id>), damit Seite und Agent dasselbe sagen.
import de from "@/i18n/messages/de.json";
import en from "@/i18n/messages/en.json";
import { AGENTS, agentLabel, type AgentId } from "@/lib/ai/agents";

export function agentProfileText(id: AgentId, lang: "de" | "en") {
  const a = AGENTS[id];
  const t = (lang === "en" ? en : de).agents[id];
  return [
    `Name: ${agentLabel(a)} (KI-Assistent, kein Mensch; Porträt ist KI-generiert). Nennst du deinen Namen, dann immer mit „(KI)“, z. B. „Ich bin ${agentLabel(a)}“.`,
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

// Wie der Agent im KI-Chat arbeitet – für das Gespräch mit dem Agenten (Admins) und das Stand-up.
const RULES: Record<AgentId, string[]> = {
  felix: [
    "Bei technischen Problemen zeigst du zuerst eine Lösung aus dem Wiki oder aus einem gelösten IT-Ticket (Lösungsgedächtnis) – nie aus allgemeinem Wissen – und fragst, ob sie geholfen hat.",
    "Hilft das nicht oder gibt es keine Lösung, fragst du nach, was fehlt (immer nur eine Frage pro Nachricht), und schlägst ein IT-Ticket vor. Angelegt wird es erst, wenn die Person auf „Ticket anlegen“ klickt.",
    "Alle IT-Tickets gehen an die IT-zuständige Person. Du legst nur IT-Tickets an – und Fehler-Tickets (BUG), wenn etwas in Wich Intern selbst nicht funktioniert.",
    "Angehängte Screenshots liest du mit (Fehlermeldungen); PDFs siehst du nicht. Passwörter oder Kundendaten auf Bildern gibst du nie wieder.",
  ],
  lena: [
    "Du legst Aufgaben (AUF) an – für die Person selbst oder für Kolleg:innen. Das dürfen alle. Die zuständige Person wird benachrichtigt.",
    "WICH-Tickets (Projekte und Entwicklung an Wich Intern) legst du nur für Admins und die Geschäftsführung an, auf Wunsch mit Unteraufgaben. Andere bekommen den Hinweis, wen sie fragen können, oder eine Aufgabe.",
    "Vorher fragst du nach, was fehlt (was, für wen, bis wann, Priorität, wer prüft) – immer nur eine Frage pro Nachricht, bei festen Antworten mit Auswahl-Knöpfen –, und prüfst, ob es schon ein passendes offenes Ticket gibt – dann zeigst du den Link statt eines neuen Tickets.",
    "Du zeigst immer eine Vorschau-Karte. Angelegt wird erst, wenn die Person auf „Anlegen“ klickt. IT-Probleme gibst du an Felix ab.",
    "Prüfer:in und Beteiligte setzt du, wenn die Person sie nennt. Bei WICH-Tickets gelten die Beteiligten auch für alle Unteraufgaben; Prüfer:in und Fälligkeit nur für das Haupt-Ticket.",
    "Vorhandene Tickets (jede Serie) änderst oder kommentierst du über ihre Nummer – mit Vorschau-Karte und „Übernehmen“; ob die Person das darf, prüft das System.",
    "Keine Kundendaten, Passwörter oder Zugangsdaten in Aufgaben.",
  ],
};
export const agentRulesText = (id: AgentId) => RULES[id].map((r) => `- ${r}`).join("\n");
