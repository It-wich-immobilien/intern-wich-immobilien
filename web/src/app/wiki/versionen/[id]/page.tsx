// /wiki/versionen/<pageId>?v=<n> – version history of a page, view and (admins) restore
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { restoreVersion } from "@/lib/wiki/actions";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

export default async function VersionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { t, locale } = await getMessages();
  const { id } = await params;
  const { v } = await searchParams;
  const supabase = await createClient();
  const { isAdmin } = await getWikiRights();

  const [{ data: page }, { data: versions }] = await Promise.all([
    supabase.from("pages").select("id, title, path").eq("id", id).maybeSingle(),
    supabase
      .from("page_versions")
      .select("version, title, status, created_by, created_at")
      .eq("page_id", id)
      .order("version", { ascending: false }),
  ]);
  if (!page || !versions) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;

  // Names of the people who made the changes
  const ids = [...new Set(versions.map((x) => x.created_by).filter(Boolean))] as string[];
  const { data: people } = ids.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", ids)
    : { data: [] };
  const nameOf = (uid: string | null) => {
    const p = people?.find((x) => x.id === uid);
    return p ? p.full_name || p.email : t.wikiVersions.system;
  };
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short" });

  const selected = v ? Number(v) : null;
  const { data: shown } = selected
    ? await supabase
        .from("page_versions")
        .select("version, title, content_md")
        .eq("page_id", id)
        .eq("version", selected)
        .maybeSingle()
    : { data: null };
  const latest = versions[0]?.version;

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <Link href={`/wiki/${page.path}`} className="text-sm text-neutral-500 hover:underline">
          ← {page.title}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t.wikiVersions.title}</h1>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 text-left text-neutral-500">
              <th className="py-2">#</th>
              <th>{t.wikiVersions.when}</th>
              <th>{t.wikiVersions.who}</th>
              <th>{t.wikiVersions.pageTitle}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {versions.map((x) => (
              <tr key={x.version} className={"border-b border-neutral-100 " + (x.version === selected ? "bg-neutral-50" : "")}>
                <td className="py-2 font-medium">{x.version}</td>
                <td>{fmt(x.created_at)}</td>
                <td>{nameOf(x.created_by)}</td>
                <td>{x.title}</td>
                <td className="text-right">
                  <Link href={`/wiki/versionen/${id}?v=${x.version}`} className="underline">
                    {t.wikiVersions.view}
                  </Link>
                  {x.version === latest && <span className="ml-2 text-xs text-neutral-500">({t.wikiVersions.current})</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {shown && (
        <div className="rounded-lg border border-neutral-200 bg-white p-6 md:p-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
            <h2 className="text-xl font-bold">
              {t.wikiVersions.version} {shown.version}: {shown.title}
            </h2>
            {isAdmin && shown.version !== latest && (
              <form action={restoreVersion} className="w-56">
                <input type="hidden" name="page_id" value={id} />
                <input type="hidden" name="version" value={shown.version} />
                <SubmitButton label={t.wikiVersions.restore} pendingLabel={t.auth.pending} />
              </form>
            )}
          </div>
          <MarkdownContent markdown={shown.content_md} />
        </div>
      )}
    </div>
  );
}
