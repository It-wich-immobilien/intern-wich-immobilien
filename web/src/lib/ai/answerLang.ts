// One language setting for the AI chat (Caleb, 15.12.2026): the language field next to "Diktieren"
// decides both the dictation language and the language every assistant answers in.
// The DE/EN switch at the top only changes the interface.

/** localStorage key of the chat language (the picker next to "Diktieren"). */
export const CHAT_LANG_KEY = "ki-chat-voice-lang";

// German names, used inside the (German) system prompts
const NAMES_DE: Record<string, string> = {
  de: "Deutsch", en: "Englisch", fr: "Französisch", es: "Spanisch", it: "Italienisch", pt: "Portugiesisch",
  nl: "Niederländisch", pl: "Polnisch", tr: "Türkisch", ru: "Russisch", uk: "Ukrainisch", ar: "Arabisch",
  hi: "Hindi", zh: "Chinesisch", ja: "Japanisch", ko: "Koreanisch",
};

/** Validated chat language: the chosen one if allowed, otherwise the interface language. */
export function chatLang(requested: unknown, allowed: string[], fallback: "de" | "en"): string {
  return typeof requested === "string" && allowed.includes(requested) ? requested : fallback;
}

/** Prompt rule: always answer in the chosen chat language. */
export function answerLangRule(lang: string): string {
  const name = NAMES_DE[lang] ?? lang;
  return `- Antworte IMMER auf ${name}. Das ist die Sprache, die die Person im Chat eingestellt hat (dieselbe wie fürs Diktieren). Das gilt auch, wenn sie in einer anderen Sprache schreibt oder fremdsprachige Texte einfügt. Ticket-Inhalte übernimmst du in der Sprache, in der sie geliefert wurden.`;
}
