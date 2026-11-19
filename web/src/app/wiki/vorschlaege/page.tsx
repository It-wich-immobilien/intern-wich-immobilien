// /wiki/vorschlaege – my suggestions and their status
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { withdrawRequest } from "@/lib/wiki/actions";
import { Alert } from "@/components/ui/Alert";

type Row = {
  id: string;
  kind: "new" | "edit";
  title: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  created_at: string;
  review_comment: string | null;
  page_id: string | null;
  result: { path: string } | null;
};

export default async function MySuggestionsPage({ searchParams }: { searchParams: Promise<{ eingereicht?: string }> }) {
  const { t, locale } = await getMessages();
  const { eingereicht } = await searchParams;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = typeof claims?.claims?.sub === "string" ? claims.claims.sub : "";

  const { data } = await supabase
    .from("page_change_requests")
    .select("id, kind, title, status, created_at, review_comment, page_id, result:pages!page_change_requests_result_page_id_fkey(path)")
    .eq("created_by", uid)
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as unknown as Row[];
  const tm = t.wikiMine;
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short" });
  const badge: Record<Row["status"], string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-green-100 text-green-800",
    rejected: "bg-red-100 text-red-800",
    withdrawn: "bg-neutral-100 text-neutral-600",
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <h1 className="text-2xl font-bold">{tm.title}</h1>
        <p className="mt-1 text-sm text-neutral-600">{tm.intro}</p>
      </div>
      {eingereicht && <Alert kind="success">{tm.submitted}</Alert>}
      {rows.length === 0 && <p className="px-2 text-sm text-neutral-500">{tm.empty}</p>}

      {rows.map((r) => (
        <article key={r.id} className="rounded-lg border border-neutral-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={"rounded px-2 py-0.5 font-medium " + badge[r.status]}>{tm.status[r.status]}</span>
            <span className="text-neutral-500">
              {r.kind === "new" ? t.wikiReview.kindNew : t.wikiReview.kindEdit} · {fmt(r.created_at)}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-semibold">{r.title}</h2>
          {r.review_comment && (
            <p className="mt-2 rounded bg-neutral-50 p-3 text-sm text-neutral-700">
              <span className="font-medium">{tm.adminComment}:</span> {r.review_comment}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            {r.status === "approved" && r.result && (
              <Link href={`/wiki/${r.result.path}`} className="underline">
                {tm.openPage}
              </Link>
            )}
            {r.status === "pending" && (
              <>
                <Link
                  href={r.kind === "new" ? `/wiki/neu?vorschlag=${r.id}` : `/wiki/bearbeiten/${r.page_id}`}
                  className="underline"
                >
                  {tm.continueEditing}
                </Link>
                <form action={withdrawRequest}>
                  <input type="hidden" name="request_id" value={r.id} />
                  <button type="submit" className="text-red-700 underline">
                    {tm.withdraw}
                  </button>
                </form>
              </>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
