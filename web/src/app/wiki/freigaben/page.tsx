// /wiki/freigaben – admin inbox: approve or reject suggestions
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { reviewChange } from "@/lib/wiki/actions";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { Alert } from "@/components/ui/Alert";
import { TriangleAlert } from "lucide-react";

import { GermanHint } from "@/components/ui/GermanHint";
type Row = {
  id: string;
  kind: "new" | "edit";
  title: string;
  content_md: string;
  created_at: string;
  base_updated_at: string | null;
  source: "user" | "doc-sync";
  requester: { full_name: string | null; email: string } | null;
  page: { title: string; path: string; content_md: string; updated_at: string } | null;
  parent: { title: string; path: string } | null;
};

export default async function ApprovalsPage() {
  const { t, locale } = await getMessages();
  const { isAdmin } = await getWikiRights();
  if (!isAdmin) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;

  const supabase = await createClient();
  const { data } = await supabase
    .from("page_change_requests")
    .select(
      "id, kind, title, content_md, created_at, base_updated_at, source, " +
        "requester:profiles!page_change_requests_created_by_fkey(full_name, email), " +
        "page:pages!page_change_requests_page_id_fkey(title, path, content_md, updated_at), " +
        "parent:pages!page_change_requests_parent_id_fkey(title, path)"
    )
    .eq("status", "pending")
    .order("created_at");
  const rows = (data ?? []) as unknown as Row[];
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short" });
  const tr = t.wikiReview;

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <h1 className="text-2xl font-bold">{tr.title}</h1>
        <p className="mt-1 text-sm text-neutral-600">{tr.intro}</p>
      </div>

      {rows.length === 0 && <p className="px-2 text-sm text-neutral-500">{tr.empty}</p>}

      {rows.map((r) => {
        // The page changed after the suggestion was started → warn the admin.
        const outdated = r.kind === "edit" && r.page && r.base_updated_at && r.page.updated_at > r.base_updated_at;
        return (
          <article key={r.id} className="rounded-lg border border-neutral-200 bg-white p-6">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className={"rounded px-2 py-0.5 font-medium " + (r.kind === "new" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800")}>
                {r.kind === "new" ? tr.kindNew : tr.kindEdit}
              </span>
              {r.source === "doc-sync" && (
                <span className="rounded bg-red-100 px-2 py-0.5 font-medium text-red-800"><TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />{tr.conflictBadge}</span>
              )}
              <span className="text-neutral-600">
                {r.source === "doc-sync" ? tr.docSyncAuthor : r.requester?.full_name || r.requester?.email} · {fmt(r.created_at)}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold">{r.title}</h2>
            <p className="text-sm text-neutral-500">
              {r.kind === "new" && r.parent && (
                <>
                  {tr.under}: <Link href={`/wiki/${r.parent.path}`} className="underline">{r.parent.title}</Link>
                </>
              )}
              {r.kind === "edit" && r.page && (
                <>
                  {tr.page}: <Link href={`/wiki/${r.page.path}`} className="underline">{r.page.title}</Link>
                </>
              )}
            </p>
            {r.source === "doc-sync" && (
              <div className="mt-3">
                <Alert kind="error">{tr.conflictText}</Alert>
              </div>
            )}
            {outdated && r.source !== "doc-sync" && (
              <div className="mt-3">
                <Alert kind="error">{tr.outdated}</Alert>
              </div>
            )}

            <div className={"mt-4 grid gap-4 " + (r.kind === "edit" ? "lg:grid-cols-2" : "")}>
              {r.kind === "edit" && r.page && (
                <div className="rounded-md border border-neutral-200 p-4">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{tr.current}</h3>
                  <MarkdownContent markdown={r.page.content_md} />
                </div>
              )}
              <div className="rounded-md border-2 border-neutral-900 p-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{tr.proposed}</h3>
                <MarkdownContent markdown={r.content_md} />
              </div>
            </div>

            <form action={reviewChange} className="mt-4 space-y-3">
              <input type="hidden" name="request_id" value={r.id} />
              <label className="block text-sm font-medium text-neutral-700">
                {tr.comment}
                <textarea
                  name="comment"
                  rows={2}
                  className="mt-1 block w-full rounded-md border border-neutral-300 p-2 text-sm outline-none focus:border-neutral-900"
                />
                <GermanHint />
              </label>
              <div className="flex gap-3">
                <button
                  type="submit"
                  name="decision"
                  value="approve"
                  className="rounded-md bg-green-700 px-4 py-2 font-medium text-white hover:bg-green-800"
                >
                  {tr.approve}
                </button>
                <button
                  type="submit"
                  name="decision"
                  value="reject"
                  className="rounded-md border border-red-300 bg-white px-4 py-2 font-medium text-red-700 hover:bg-red-50"
                >
                  {tr.reject}
                </button>
              </div>
            </form>
          </article>
        );
      })}
    </div>
  );
}
