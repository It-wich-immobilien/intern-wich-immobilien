// Red + crossed out = removed, green = added (ticket history).
import { diffText } from "@/lib/tickets/diff";

export function DiffText({ before, after }: { before: string; after: string }) {
  return (
    <span className="whitespace-pre-wrap">
      {diffText(before, after).map((p, i) =>
        p.type === "same" ? (
          <span key={i}>{p.text}</span>
        ) : p.type === "del" ? (
          <del key={i} className="rounded-sm bg-red-50 text-red-800 line-through decoration-red-800/60">
            {p.text}
          </del>
        ) : (
          <ins key={i} className="rounded-sm bg-green-50 text-green-700 no-underline">
            {p.text}
          </ins>
        ),
      )}
    </span>
  );
}
