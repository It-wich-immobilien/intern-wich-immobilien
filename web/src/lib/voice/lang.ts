// Is a text German or English? Simple word count – good enough to pick the right voice.
const DE = /\b(der|die|das|und|ist|nicht|ich|du|sie|wir|ein|eine|mit|für|auf|zu|den|dem|im|wie|kann|bitte|oder|auch|wird|sind|hat|dass|über|unter)\b/gi;
const EN = /\b(the|and|is|not|you|we|a|an|with|for|on|to|of|in|how|can|please|or|also|will|are|has|that|this|your|it)\b/gi;

export function detectLang(text: string, fallback: "de" | "en" = "de"): "de" | "en" {
  const de = (text.match(DE) ?? []).length + (/[äöüß]/i.test(text) ? 2 : 0);
  const en = (text.match(EN) ?? []).length;
  if (de === en) return fallback;
  return de > en ? "de" : "en";
}
