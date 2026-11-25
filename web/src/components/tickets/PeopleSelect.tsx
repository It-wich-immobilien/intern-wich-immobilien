"use client";
// Pick several colleagues (search + chips). Sends hidden inputs with the given name (one per person).
import { useMemo, useState } from "react";
import type { PersonOption } from "@/lib/tickets/people";
import { X } from "lucide-react";

export function PeopleSelect({
  name,
  people,
  exclude = [],
  t,
}: {
  name: string;
  people: PersonOption[];
  exclude?: string[];
  t: { search: string; none: string; remove: string; test: string };
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const hits = people
    .filter((p) => !chosen.includes(p.id) && !exclude.includes(p.id))
    .filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 8);

  return (
    <div className="space-y-2">
      {chosen.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {chosen.map((id) => (
            <li key={id} className="flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1 text-sm text-brand">
              {byId.get(id)?.name}
              <button type="button" aria-label={t.remove} onClick={() => setChosen(chosen.filter((x) => x !== id))} className="ml-1 hover:text-red-700">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.search}
        className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm sm:w-80"
      />
      {q.trim() && (
        <ul className="max-w-80 divide-y divide-neutral-100 rounded-md border border-neutral-200 bg-white text-sm">
          {hits.length === 0 && <li className="px-3 py-2 text-neutral-500">{t.none}</li>}
          {hits.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  setChosen([...chosen, p.id]);
                  setQ("");
                }}
                className="w-full px-3 py-2 text-left hover:bg-neutral-100"
              >
                {p.name}
                {p.isTest && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs text-amber-900">{t.test}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
