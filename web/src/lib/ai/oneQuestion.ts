// One question per message (Niclas 14.12.2026, T1; Caleb: for every AI assistant, never 2 or 3 at once).
// The instructions already say so, but the model does not always keep to it. This guard keeps the FIRST question of an
// answer and drops every later question sentence or question list item; statements stay. It only touches the visible
// text – blocks like <aufgabe_vorschlag> or answer buttons after it are left as they are.
// Used live while the answer streams (what the person sees) and when the answer is saved (what the AI reads back
// as history), so both always show the same single question.

// a question sentence ends with "?", maybe followed by a closing quote or bracket
const QUESTION_END = /\?["“”»)\]]*$/;

function sentences(line: string): string[] {
  // split after . ! ? (plus closing quotes/brackets) followed by a space; keeps the punctuation
  return line.match(/[^.!?]*[.!?]+["“”»)\]]*\s*|[^.!?]+$/g) ?? [line];
}

const isQuestion = (s: string) => QUESTION_END.test(s.trim());

export function oneQuestion(visible: string): string {
  let asked = false;
  const out: string[] = [];
  for (const line of visible.split("\n")) {
    const listItem = /^\s*(?:[-*•]|\d+[.)])\s+/.test(line);
    if (asked && listItem && line.includes("?")) continue; // a further question as list item
    const kept: string[] = [];
    for (const s of sentences(line)) {
      if (isQuestion(s)) {
        if (asked) break; // a further question: drop it and the rest of the line (usually its answer options)
        asked = true;
      }
      kept.push(s);
    }
    const text = kept.join("").trimEnd();
    if (!text.trim() && line.trim()) continue; // the line held only dropped questions
    out.push(text);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
}

// whole raw answer: guard the visible part, keep blocks (drafts, buttons, markers) unchanged
export function oneQuestionRaw(raw: string, visible: (r: string) => string): string {
  const head = visible(raw);
  if (!head) return raw;
  const at = raw.indexOf(head);
  if (at < 0) return raw;
  return raw.slice(0, at) + oneQuestion(head) + raw.slice(at + head.length);
}
