// Singular for "1 …" (Niclas, 14.12.2026: "1 Kampagnen" → "1 Kampagne").
// Texts keep one form with {n}; after filling in, a lone "1" before a plural noun becomes singular.
// Only the exact number 1 changes, so "11 Kampagnen" or "1.234 Kampagnen" stay as they are.
const SINGULAR: Record<string, string> = {
  Kampagnen: "Kampagne",
  Anzeigen: "Anzeige",
  Leads: "Lead",
  Tickets: "Ticket",
  campaigns: "campaign",
  ads: "ad",
  leads: "lead",
  tickets: "ticket",
};
const ONE = new RegExp(`(^|[^\\d.,])1 (${Object.keys(SINGULAR).join("|")})\\b`, "g");

export function singularOne(text: string): string {
  return text.replace(ONE, (_m, before: string, word: string) => `${before}1 ${SINGULAR[word]}`);
}
