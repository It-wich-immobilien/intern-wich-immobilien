// /wiki/suche?q=… – full-text search. The database only returns pages the person may see.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";

type Hit = { id: string; path: string; title: string; snippet: string };

// "…⟦Wort⟧…" → text with <mark>
function Highlight({ text }: { text: string }) {
  return (
    <>
      {text.split(/(⟦[^⟧]*⟧)/g).map((part, i) =>
        part.startsWith("⟦") ? (
          <mark key={i} className="rounded bg-amber-100 px-0.5 text-neutral-900">
            {part.slice(1, -1)}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { t } = await getMessages();
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 200);

  let hits: Hit[] = [];
  if (query.length >= 2) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("wiki_search", { p_q: query });
    hits = (data ?? []) as Hit[];
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 md:p-8">
      <h1 className="text-2xl font-bold">{t.wikiSearch.title}</h1>
      <form action="/wiki/suche" className="mt-4 flex gap-2">
        <input
          name="q"
          defaultValue={query}
          autoFocus
          type="search"
          placeholder={t.wikiSearch.placeholder}
          className="w-full rounded-md border border-neutral-300 px-3 py-2 outline-none focus:border-neutral-900"
        />
        <button className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700">
          {t.wikiSearch.button}
        </button>
      </form>

      {query.length < 2 ? (
        <p className="mt-6 text-sm text-neutral-500">{t.wikiSearch.hint}</p>
      ) : hits.length === 0 ? (
        <p className="mt-6 text-neutral-600">{t.wikiSearch.none.replace("{q}", query)}</p>
      ) : (
        <>
          <p className="mt-6 text-sm text-neutral-500">
            {t.wikiSearch.count.replace("{n}", String(hits.length)).replace("{q}", query)}
          </p>
          <ul className="mt-3 divide-y divide-neutral-200">
            {hits.map((h) => (
              <li key={h.id} className="py-4">
                <Link href={`/wiki/${h.path}`} className="text-lg font-semibold text-neutral-900 hover:underline">
                  {h.title}
                </Link>
                <p className="text-xs text-neutral-500">/wiki/{h.path}</p>
                {h.snippet && (
                  <p className="mt-1 line-clamp-3 text-sm text-neutral-700">
                    <Highlight text={h.snippet} />
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
