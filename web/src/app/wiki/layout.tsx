// /wiki – frame with the page tree on the left and the page on the right.
import type { ReactNode } from "react";
import { getMessages } from "@/i18n/server";
import { listPages } from "@/lib/wiki/queries";
import { buildTree } from "@/lib/wiki/tree";
import { withEnglishTitles } from "@/lib/wiki/translation";
import Link from "next/link";
import { PageTree } from "@/components/wiki/PageTree";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { Search } from "lucide-react";

export default async function WikiLayout({ children }: { children: ReactNode }) {
  const { t, locale } = await getMessages();
  const tree = buildTree(await withEnglishTitles(await listPages(), locale)); // Englisch: übersetzte Titel (0051)
  const { isAdmin } = await getWikiRights();
  let pendingCount = 0;
  if (isAdmin) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("page_change_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    pendingCount = count ?? 0;
  }

  return (
    <div className="flex flex-col gap-8 md:flex-row">
      <aside className="md:w-64 md:shrink-0">
        <nav aria-label={t.wiki.treeTitle} className="md:sticky md:top-[calc(var(--topbar-h)+1.5rem)]">
          <form action="/wiki/suche" role="search" className="relative mb-4">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden />
            <input
              name="q"
              type="search"
              placeholder={t.wikiSearch.placeholder}
              aria-label={t.wikiSearch.title}
              className="w-full rounded-md border border-neutral-300 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-neutral-900"
            />
          </form>
          <h2 className="mb-3 px-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{t.wiki.treeTitle}</h2>
          {tree.length > 0 ? (
            <PageTree
              nodes={tree}
              canArrange={isAdmin}
              labels={{
                draftLabel: t.wiki.status.draft,
                expandLabel: t.wiki.expand,
                collapseLabel: t.wiki.collapse,
                arrange: t.wikiMove.arrange,
                arrangeDone: t.wikiMove.arrangeDone,
                arrangeHint: t.wikiMove.arrangeHint,
                dropTop: t.wikiMove.dropTop,
                moving: t.wikiMove.moving,
                moveErrors: t.wikiMove.errors,
              }}
            />
          ) : (
            <p className="px-2 text-sm text-neutral-500">{t.wiki.empty}</p>
          )}
          <div className="mt-6 space-y-1 border-t border-neutral-200 pt-4 text-sm">
            <Link href="/wiki/protokoll" className="block rounded px-2 py-1 text-neutral-700 hover:bg-neutral-100">
              {t.wiki.changeLog}
            </Link>
            <Link href="/wiki/vorschlaege" className="block rounded px-2 py-1 text-neutral-700 hover:bg-neutral-100">
              {t.wiki.mySuggestions}
            </Link>
            {isAdmin && (
              <Link
                href="/wiki/freigaben"
                className="flex items-center justify-between rounded px-2 py-1 font-medium text-neutral-900 hover:bg-neutral-100"
              >
                {t.wiki.approvals}
                {pendingCount > 0 && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{pendingCount}</span>
                )}
              </Link>
            )}
          </div>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
