// Code blocks without a language get "text", so the editor never sees an empty language.
export function normalizeFences(markdown: string): string {
  let inside = false;
  return markdown
    .split("\n")
    .map((line) => {
      const match = line.match(/^(\s*)```(.*)$/);
      if (!match) return line;
      if (!inside) {
        inside = true;
        return match[2].trim() === "" ? `${match[1]}\`\`\`text` : line;
      }
      inside = false;
      return line;
    })
    .join("\n");
}
