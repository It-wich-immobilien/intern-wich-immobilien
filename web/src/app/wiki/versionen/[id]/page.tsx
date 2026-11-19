// /wiki/versionen/<pageId>?v=<n> – history of one page: every change with author, note and
// comparison to the previous version. Admins can undo a change or restore any version.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { namesFor } from "@/lib/wiki/people";
import { restoreVersion } from "@/lib/wiki/actions";
import { DiffView } from "@/components/wiki/DiffView";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

type Version = {
  version: number;
  title: string;
  content_md: string;
  created_by: string | null;
  approved_by: string | null;
  created_at: string;
  note: string | null;
};

export default async function VersionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string; ansicht?: string }>;
}) {
  const { t, locale } = await getMessages();
  const { id } = await params;
  const { v, ansicht } = await searchParams;
  const supabase = await createClient();
  const { manageAccess: canRestore } = await getWikiRights(id);
  const tv = t.wikiVersions;

  const [{ data: page }, { data }] = await Promise.all([
    supabase.from("pages").select("id, title, path").eq("id", id).maybeSingle(),
    supabase
      .from("page_versions")
      .select("version, title, content_md, created_by, approved_by, created_at, note")
      .eq("page_id", id)
      .order("version", { ascending: false }),
  ]);
  const versions = (data ?? []) as Version[];
  if (!page || versions.length === 0) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;

  const names = await namesFor(versions.flatMap((x) => [x.created_by, x.approved_by]));
  const who = (uid: string | null) => (uid ? names.get(uid) ?? "–" : tv.system);
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short" });

  const latest = versions[0].version;
  const selected = versions.find((x) => x.version === Number(v)) ?? versions[0];
  const previous = versions.find((x) => x.version === selected.version - 1);
  const showContent = ansicht === "inhalt";

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <Link href={`/wiki/${page.path}`} className="text-sm text-neutral-500 hover:underline">
          ← {page.title}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{tv.title}</h1>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-neutral-500">
                <th className="py-2 pr-3">#</th>
                <th className="pr-3">{tv.when}</th>
                <th className="pr-3">{tv.who}</th>
                <th className="pr-3">{tv.what}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {versions.map((x) => (
                <tr key={x.version} className={"border-b border-neutral-100 " + (x.version === selected.version ? "bg-neutral-50" : "")}>
                  <td className="py-2 pr-3 font-medium">{x.version}</td>
                  <td className="pr-3 whitespace-nowrap">{fmt(x.created_at)}</td>
                  <td className="pr-3">
                    {who(x.created_by)}
                    {x.approved_by && (
                      <span className="block text-xs text-neutral-500">
                        {tv.approvedBy} {who(x.approved_by)}
                      </span>
                    )}
                  </td>
                  <td className="pr-3 text-neutral-600">
                    {x.note ?? (x.version === 1 ? tv.noteCreated : tv.noteEdited)}
                    {x.version === latest && <span className="ml-2 rounded bg-neutral-100 px-1.5 text-xs">{tv.current}</span>}
                  </td>
                  <td className="text-right">
                    <Link href={`/wiki/versionen/${id}?v=${x.version}`} className="underline">
                      {tv.view}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
          <div>
            <h2 className="text-xl font-bold">
              {tv.version} {selected.version}: {selected.title}
            </h2>
            <p className="text-sm text-neutral-500">
              {who(selected.created_by)} · {fmt(selected.created_at)}
            </p>
          </div>
          <div className="flex gap-2 text-sm">
            <Link
              href={`/wiki/versionen/${id}?v=${selected.version}`}
              className={"rounded-md border px-3 py-1.5 " + (!showContent ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300")}
            >
              {tv.showChanges}
            </Link>
            <Link
              href={`/wiki/versionen/${id}?v=${selected.version}&ansicht=inhalt`}
              className={"rounded-md border px-3 py-1.5 " + (showContent ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300")}
            >
              {tv.showContent}
            </Link>
          </div>
        </div>

        {canRestore && (
          <div className="mb-6 flex flex-wrap gap-3">
            {selected.version === latest && previous && (
              <form action={restoreVersion} className="w-72">
                <input type="hidden" name="page_id" value={id} />
                <input type="hidden" name="version" value={previous.version} />
                <input type="hidden" name="note" value={`${tv.undoNote} ${selected.version}`} />
                <SubmitButton label={tv.undo} pendingLabel={t.auth.pending} />
              </form>
            )}
            {selected.version !== latest && (
              <form action={restoreVersion} className="w-72">
                <input type="hidden" name="page_id" value={id} />
                <input type="hidden" name="version" value={selected.version} />
                <SubmitButton label={tv.restore} pendingLabel={t.auth.pending} />
              </form>
            )}
          </div>
        )}

        {showContent ? (
          <MarkdownContent markdown={selected.content_md} />
        ) : previous ? (
          <>
            <p className="mb-2 text-sm text-neutral-500">
              {tv.comparedTo} {previous.version}
              {previous.title !== selected.title && (
                <>
                  {" "}
                  · {tv.titleChanged}: „{previous.title}“ → „{selected.title}“
                </>
              )}
            </p>
            <DiffView
              before={previous.content_md}
              after={selected.content_md}
              noChanges={tv.noChanges}
              linesHidden={tv.linesHidden}
            />
          </>
        ) : (
          <p className="text-sm text-neutral-500">{tv.firstVersion}</p>
        )}
      </div>
    </div>
  );
}
