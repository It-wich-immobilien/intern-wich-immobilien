// Switch "Liste | Board" in "Aufgaben & Tickets". The choice is remembered in a cookie (route /aufgaben/darstellung).
import Link from "next/link";
import { Columns3, List } from "lucide-react";

export function ViewToggle({ view, back, labels }: { view: "liste" | "board"; back: string; labels: { list: string; board: string } }) {
  const item = (value: "liste" | "board", label: string, Icon: typeof List) => (
    <Link
      href={`/aufgaben/darstellung?v=${value}&zurueck=${encodeURIComponent(back)}`}
      aria-current={view === value ? "true" : undefined}
      className={
        "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors " +
        (view === value ? "bg-brand/10 text-brand" : "text-neutral-600 hover:bg-neutral-100")
      }
    >
      <Icon className="h-4 w-4" aria-hidden /> {label}
    </Link>
  );
  return (
    <span className="inline-flex overflow-hidden rounded-lg border border-neutral-200" role="group">
      {item("liste", labels.list, List)}
      {item("board", labels.board, Columns3)}
    </span>
  );
}
