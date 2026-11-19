// Shows what changed between two versions: red = removed, green = added.
import { diffLines, withContext } from "@/lib/wiki/diff";

export function DiffView({
  before,
  after,
  noChanges,
  linesHidden,
}: {
  before: string;
  after: string;
  noChanges: string;
  linesHidden: string; // e.g. "{n} unveränderte Zeilen"
}) {
  const lines = withContext(diffLines(before, after));
  if (!lines.some((l) => l.type === "add" || l.type === "del")) {
    return <p className="text-sm text-neutral-500">{noChanges}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-md border border-neutral-200 font-mono text-xs leading-5">
      {lines.map((l, idx) =>
        l.type === "gap" ? (
          <div key={idx} className="bg-neutral-50 px-3 py-1 text-neutral-400">
            ⋯ {linesHidden.replace("{n}", String(l.count))}
          </div>
        ) : (
          <div
            key={idx}
            className={
              "whitespace-pre-wrap px-3 " +
              (l.type === "add" ? "bg-green-50 text-green-900" : l.type === "del" ? "bg-red-50 text-red-900 line-through decoration-red-300" : "text-neutral-600")
            }
          >
            <span className="mr-2 select-none text-neutral-400">{l.type === "add" ? "+" : l.type === "del" ? "−" : " "}</span>
            {l.text || " "}
          </div>
        )
      )}
    </div>
  );
}
