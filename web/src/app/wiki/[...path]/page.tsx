// /wiki/<path> – shows one documentation page.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getPageByPath, listPages } from "@/lib/wiki/queries";
import { ancestors } from "@/lib/wiki/tree";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { getWikiRights } from "@/lib/wiki/permissions";
import { createClient } from "@/lib/supabase/server";
import { namesFor } from "@/lib/wiki/people";
import { Languages, Lock } from "lucide-react";
import { getTranslation, withEnglishTitles } from "@/lib/wiki/translation";

export default async function WikiPage({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{ original?: string }>;
}) {
  const { t, locale } = await getMessages();
  const { path } = await params;
  const { original } = await searchParams;
  const pagePath = path.map(decodeURIComponent).join("/");

  const page = await getPageByPath(pagePath);
  if (!page) {
    // Moved page? Old addresses forward to the new place.
    const supabase = await createClient();
    const { data: moved } = await supabase
      .from("page_redirects")
      .select("page:pages(path)")
      .eq("old_path", pagePath)
      .maybeSingle();
    const target = (moved?.page as { path: string } | { path: string }[] | null | undefined);
    const newPath = Array.isArray(target) ? target[0]?.path : target?.path;
    if (newPath) redirect(`/wiki/${newPath}`);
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

  const crumbs = ancestors(await withEnglishTitles(await listPages(), locale), page.id);
  const { direct, canEdit, manageAccess, vaultRoot } = await getWikiRights(page.id);

  // Englisch (0051): gespeicherte Übersetzung zeigen, wenn sie zur deutschen Seite passt. Vertrauliche Bereiche
  // werden nie übersetzt (gehen nie an einen KI-Anbieter). ?original=1 zeigt die verbindliche deutsche Fassung.
  const tl = t.translation;
  const translation = locale === "en" && !vaultRoot ? await getTranslation(page, locale) : null;
  const showEnglish = Boolean(translation?.current) && original !== "1";
  const shownTitle = showEnglish ? translation!.title : page.title;
  const shownContent = showEnglish ? translation!.content_md : page.content_md;

  // Who created the page and who changed it last (from the version history)
  const supabase = await createClient();
  const [{ data: first }, { data: last }, { data: owner }] = await Promise.all([
    supabase.from("page_versions").select("created_by, created_at").eq("page_id", page.id).order("version").limit(1).maybeSingle(),
    supabase
      .from("page_versions")
      .select("version, created_by, created_at")
      .eq("page_id", page.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("pages").select("created_by").eq("id", page.id).maybeSingle(),
  ]);
  const creatorId = owner?.created_by ?? first?.created_by ?? null;

  // Confidential area: who is in it (the list is kept on the top page of the area)
  const { data: vault } = vaultRoot
    ? await supabase.from("pages").select("id, title, path, access:page_access(user_id)").eq("id", vaultRoot).maybeSingle()
    : { data: null };
  const vaultMembers = ((vault?.access ?? []) as { user_id: string | null }[]).map((a) => a.user_id);
  const personIds = page.access.map((a) => a.user_id);

  const names = await namesFor([creatorId, last?.created_by, ...vaultMembers, ...personIds]);
  const who = (id: string | null | undefined) => (id ? names.get(id) ?? "–" : t.wikiVersions.system);
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;
  const visibleFor = vaultRoot
    ? vaultMembers.map((id) => who(id)).join(", ")
    : page.access.map((a) => (a.role ? roleName(a.role) : a.user_id ? who(a.user_id) : "")).filter(Boolean).join(", ");
  const fmtDate = (d: string) =>
    new Date(d).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  const updated = fmtDate(last?.created_at ?? page.updated_at);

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
          <h1 className="text-3xl font-bold">{shownTitle}</h1>
          <div className="flex flex-wrap gap-2 text-sm">
            {canEdit && (
              <Link
                href={`/wiki/bearbeiten/${page.id}`}
                className="rounded-md bg-neutral-900 px-3 py-1.5 font-medium text-white hover:bg-neutral-700"
              >
                {direct ? t.wiki.edit : t.wiki.suggestEdit}
              </Link>
            )}
            <Link
              href={`/wiki/neu?unter=${page.id}`}
              className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-100"
            >
              {direct ? t.wiki.addSubpage : t.wiki.suggestSubpage}
            </Link>
            <Link
              href={`/wiki/versionen/${page.id}`}
              className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-100"
            >
              {t.wiki.versions}
            </Link>
            {direct && (
              <Link
                href={`/wiki/verschieben/${page.id}`}
                className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-100"
              >
                {t.wiki.move}
              </Link>
            )}
            {manageAccess && (
              <Link
                href={`/wiki/zugriff/${vaultRoot ?? page.id}`}
                className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-100"
              >
                {t.wiki.access}
              </Link>
            )}
          </div>
        </div>
        {vault && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            <Lock className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> <span className="font-semibold">{t.wiki.confidential}</span>
            {vault.id !== page.id && (
              <>
                {" "}
                · {t.wiki.confidentialArea}{" "}
                <Link href={`/wiki/${vault.path}`} className="underline">
                  {vault.title}
                </Link>
              </>
            )}
            {" "}· {t.wiki.confidentialOnly}: <span className="font-medium">{visibleFor}</span>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-500">
          <span>
            {t.wiki.createdBy} <span className="font-medium text-neutral-700">{who(creatorId)}</span>
            {first && <> · {fmtDate(first.created_at)}</>}
          </span>
          <span>
            {t.wiki.changedBy} <span className="font-medium text-neutral-700">{who(last?.created_by)}</span> · {updated}
            {last && (
              <Link href={`/wiki/versionen/${page.id}`} className="ml-1 underline">
                (v{last.version})
              </Link>
            )}
          </span>
          {visibleFor && !vault && (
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

      {locale !== "de" && (
        <p className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Languages className="h-4 w-4 shrink-0" aria-hidden />
          {vaultRoot ? (
            tl.confidential
          ) : showEnglish ? (
            <>
              {tl.auto} <b>{tl.binding}</b>
              <Link href={`/wiki/${page.path}?original=1`} className="underline">
                {tl.showGerman}
              </Link>
            </>
          ) : translation?.current ? (
            <>
              {tl.showingGerman} <b>{tl.binding}</b>
              <Link href={`/wiki/${page.path}`} className="underline">
                {tl.showEnglish}
              </Link>
            </>
          ) : (
            <>
              {tl.pending} <b>{tl.binding}</b>
            </>
          )}
        </p>
      )}
      <MarkdownContent markdown={shownContent} />
    </article>
  );
}
