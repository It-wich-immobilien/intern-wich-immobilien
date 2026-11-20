// Shows what changed between two texts (history of a ticket): word by word, and inside a single
// changed word letter by letter – so a one-letter fix is as visible as a rewrite.
export type Part = { type: "same" | "add" | "del"; text: string };

const tokens = (s: string) => s.split(/(\s+)/).filter((x) => x !== "");

export function diffText(before: string, after: string): Part[] {
  const a = tokens(before);
  const b = tokens(after);
  // Very long texts: no word-by-word comparison (too slow) – show old and new as a whole
  if (a.length * b.length > 4_000_000) return [{ type: "del", text: before }, { type: "add", text: after }];

  // Longest common subsequence (table from the end)
  const n = a.length;
  const m = b.length;
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

  const raw: Part[] = [];
  const push = (type: Part["type"], text: string) => {
    const last = raw[raw.length - 1];
    if (last && last.type === type) last.text += text;
    else raw.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("same", a[i]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) push("del", a[i++]);
    else push("add", b[j++]);
  }
  while (i < n) push("del", a[i++]);
  while (j < m) push("add", b[j++]);

  // Something replaced by something (e.g. a typo fix): mark only the letters that really differ
  const out: Part[] = [];
  for (let k = 0; k < raw.length; k++) {
    const d = raw[k];
    const x = raw[k + 1];
    if (d.type === "del" && x?.type === "add") {
      let p = 0;
      while (p < d.text.length && p < x.text.length && d.text[p] === x.text[p]) p++;
      let s = 0;
      while (s < d.text.length - p && s < x.text.length - p && d.text[d.text.length - 1 - s] === x.text[x.text.length - 1 - s]) s++;
      if (p + s > 0) {
        if (p) out.push({ type: "same", text: d.text.slice(0, p) });
        if (d.text.length - p - s > 0) out.push({ type: "del", text: d.text.slice(p, d.text.length - s) });
        if (x.text.length - p - s > 0) out.push({ type: "add", text: x.text.slice(p, x.text.length - s) });
        if (s) out.push({ type: "same", text: d.text.slice(d.text.length - s) });
        k++;
        continue;
      }
    }
    out.push(d);
  }
  return out;
}
