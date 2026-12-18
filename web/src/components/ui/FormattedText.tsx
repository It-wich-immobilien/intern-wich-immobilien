// Plain AI text made readable (Caleb 08.12.2026): blank lines → paragraphs, "• " / "- " lines → a list,
// "Label: text" at the start of a line → bold label. No HTML from the text is ever rendered (only React text nodes).
type Block = { kind: "list"; items: string[] } | { kind: "para"; lines: string[] };

function blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const chunk of text.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== "");
    let para: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (para.length) out.push({ kind: "para", lines: para });
      if (list.length) out.push({ kind: "list", items: list });
      para = [];
      list = [];
    };
    for (const l of lines) {
      const m = /^\s*(?:[•\-–*]|\d+[.)])\s+(.*)$/.exec(l);
      if (m) {
        if (para.length) { out.push({ kind: "para", lines: para }); para = []; }
        list.push(m[1]);
      } else {
        if (list.length) { out.push({ kind: "list", items: list }); list = []; }
        para.push(l);
      }
    }
    flush();
  }
  return out;
}

// "Gründe: …" / "Reasons: …" → bold label (only short labels at the start of a line)
function Line({ text }: { text: string }) {
  const m = /^([^:]{2,40}):(\s.*)?$/.exec(text);
  if (m && !/https?$/.test(m[1])) {
    return (
      <>
        <b className="font-semibold">{m[1]}:</b>
        {m[2] ?? ""}
      </>
    );
  }
  return <>{text}</>;
}

export function FormattedText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`space-y-2 text-sm leading-relaxed ${className}`}>
      {blocks(text).map((b, i) =>
        b.kind === "list" ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.items.map((it, j) => <li key={j}><Line text={it} /></li>)}
          </ul>
        ) : (
          <p key={i}>
            {b.lines.map((l, j) => (
              <span key={j} className="block"><Line text={l} /></span>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
