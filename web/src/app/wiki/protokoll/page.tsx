// /wiki/protokoll – all changes in the wiki: who changed which page, when, and what.
// Everyone sees the changes of pages they may read. Click a change to compare and (admins) undo it.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { namesFor } from "@/lib/wiki/people";

type Row = {
  page_id: string;
  version: number;
  title: string;
  created_by: string | null;
  approved_by: string | null;
  created_at: string;
  note: string | null;
  page: { path: string; title: string } | null;
};

export default async function ChangeLogPage({ searchParams }: { searchParams: Promise<{ seite?: string }> }) {
  const { t, locale } = await getMessages();
  const { seite } = await searchParams;
  const pageNo = Math.max(1, Number(seite) || 1);
  const perPage = 50;
  const supabase = await createClient();
  const { data } = await supabase
    .from("page_versions")
    .select("page_id, version, title, created_by, approved_by, created_at, note, page:pages(path, title)")
    .order("created_at", { ascending: false })
    .range((pageNo - 1) * perPage, pageNo * perPage);
  const rows = (data ?? []) as unknown as Row[];
  const hasMore = rows.length > perPage;
  const shown = rows.slice(0, perPage);
  const names = await namesFor(shown.flatMap((r) => [r.created_by, r.approved_by]));
  const who = (uid: string | null) => (uid ? names.get(uid) ?? "–" : t.wikiVersions.system);
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short" });
  const tl = t.wikiLog;

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6">
      <h1 className="text-2xl font-bold">{tl.title}</h1>
      <p className="mt-1 text-sm text-neutral-600">{tl.intro}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 text-left text-neutral-500">
              <th className="py-2 pr-3">{t.wikiVersions.when}</th>
              <th className="pr-3">{t.wikiVersions.who}</th>
              <th className="pr-3">{tl.page}</th>
              <th className="pr-3">{t.wikiVersions.what}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.page_id}-${r.version}`} className="border-b border-neutral-100 align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{fmt(r.created_at)}</td>
                <td className="pr-3">
                  {who(r.created_by)}
                  {r.approved_by && (
                    <span className="block text-xs text-neutral-500">
                      {t.wikiVersions.approvedBy} {who(r.approved_by)}
                    </span>
                  )}
                </td>
                <td className="pr-3">
                  {r.page ? (
                    <Link href={`/wiki/${r.page.path}`} className="underline">
                      {r.page.title}
                    </Link>
                  ) : (
                    r.title
                  )}
                </td>
                <td className="pr-3 text-neutral-600">
                  v{r.version} · {r.note ?? (r.version === 1 ? t.wikiVersions.noteCreated : t.wikiVersions.noteEdited)}
                </td>
                <td className="text-right whitespace-nowrap">
                  <Link href={`/wiki/versionen/${r.page_id}?v=${r.version}`} className="underline">
                    {tl.compare}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-between text-sm">
        {pageNo > 1 ? (
          <Link href={`/wiki/protokoll?seite=${pageNo - 1}`} className="underline">
            ← {tl.newer}
          </Link>
        ) : (
          <span />
        )}
        {hasMore && (
          <Link href={`/wiki/protokoll?seite=${pageNo + 1}`} className="underline">
            {tl.older} →
          </Link>
        )}
      </div>
    </div>
  );
}
