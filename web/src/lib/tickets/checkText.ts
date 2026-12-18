// Review checklist (WICH-28) as one plain text – used for "Übersetzen" (server and browser).
type Item = { tun: string; wo: string; erscheint: string };
// the whole list as one text (for "Übersetzen" in English)
export function checksText(items: Item[], where: string, appears: string) {
  return items.map((x, i) => [`${i + 1}. ${x.tun}`, x.wo && `   ${where}: ${x.wo}`, x.erscheint && `   ${appears}: ${x.erscheint}`].filter(Boolean).join("\n")).join("\n");
}
