// /wiki/<path> – shows one documentation page.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { getPageByPath, listPages } from "@/lib/wiki/queries";
import { ancestors } from "@/lib/wiki/tree";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { getWikiRights } from "@/lib/wiki/permissions";

export default async function WikiPage({ params }: { params: Promise<{ path: string[] }> }) {
  const { t, locale } = await getMessages();
  const { path } = await params;
  const pagePath = path.map(decodeURIComponent).join("/");

  const page = await getPageByPath(pagePath);
  if (!page) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-8">
        <h1 className="text-2xl font-bold">{t.wiki.notFoundTitle}</h1>
        <p className="mt-2 text-neutral-600">{t.wiki.notFound}</p>
        <Link href="/wiki/start" className="mt-4 inline-block underline">
          {t.wiki.backToStart}
        </Link>
      </div>
    );
  }

  const crumbs = ancestors(await listPages(), page.id);
  const { isAdmin, canEdit } = await getWikiRights(page.id);
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;
  const visibleFor = page.access
    .map((a) => (a.role ? roleName(a.role) : t.wiki.individualPerson))
    .join(", ");
  const updated = new Date(page.updated_at).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <article className="rounded-lg border border-neutral-200 bg-white p-6 md:p-10">
      {crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-neutral-500">
          {crumbs.map((c) => (
            <span key={c.id}>
              <Link href={`/wiki/${c.path}`} className="hover:underline">
                {c.title}
              </Link>
              <span className="mx-2">/</span>
            </span>
          ))}
        </nav>
      )}

      <header className="mb-8 border-b border-neutral-200 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="text-3xl font-bold">{page.title}</h1>
          <div className="flex flex-wrap gap-2 text-sm">
            {canEdit && (
              <Link
                href={`/wiki/bearbeiten/${page.id}`}
                className="rounded-md bg-neutral-900 px-3 py-1.5 font-medium text-white hover:bg-neutral-700"
              >
                {isAdmin ? t.wiki.edit : t.wiki.suggestEdit}
              </Link>
            )}
            <Link
              href={`/wiki/neu?unter=${page.id}`}
              className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-100"
            >
              {isAdmin ? t.wiki.addSubpage : t.wiki.suggestSubpage}
            </Link>
            <Link
              href={`/wiki/versionen/${page.id}`}
              className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-100"
            >
              {t.wiki.versions}
            </Link>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-500">
          <span>
            {t.wiki.lastUpdated}: {updated}
          </span>
          {visibleFor && (
            <span>
              {t.wiki.visibleFor}: <span className="font-medium text-neutral-700">{visibleFor}</span>
            </span>
          )}
          {page.status !== "published" && (
            <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">
              {t.wiki.status[page.status as keyof typeof t.wiki.status] ?? page.status}
            </span>
          )}
        </div>
      </header>

      <MarkdownContent markdown={page.content_md} />
    </article>
  );
}
