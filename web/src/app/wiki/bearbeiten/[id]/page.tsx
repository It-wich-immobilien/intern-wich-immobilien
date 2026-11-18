// /wiki/bearbeiten/<pageId> – edit a page (admins / confidential-area members: live; others: suggestion)
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { PageEditor } from "@/components/wiki/PageEditor";
import { Alert } from "@/components/ui/Alert";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = await getMessages();
  const { id } = await params;
  const supabase = await createClient();
  const { direct, canEdit } = await getWikiRights(id);

  const { data: page } = await supabase
    .from("pages")
    .select("id, title, path, content_md, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (!page || !canEdit) {
    return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;
  }

  // Non-admins: continue an own open suggestion for this page instead of starting a second one.
  let request: { id: string; title: string; content_md: string } | null = null;
  if (!direct) {
    const { data } = await supabase
      .from("page_change_requests")
      .select("id, title, content_md")
      .eq("page_id", id)
      .eq("kind", "edit")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    request = data;
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 md:p-10">
      {request && (
        <div className="mb-6">
          <Alert kind="success">{t.wikiEdit.continuingSuggestion}</Alert>
        </div>
      )}
      <PageEditor
        t={t.wikiEdit}
        pending={t.auth.pending}
        locale={locale}
        direct={direct}
        mode="edit"
        initialTitle={request?.title ?? page.title}
        initialMarkdown={request?.content_md ?? page.content_md}
        pageId={page.id}
        folder={page.id}
        requestId={request?.id}
        baseUpdatedAt={page.updated_at}
        cancelHref={`/wiki/${page.path}`}
        contextLabel={`${t.wikiEdit.editing}: /wiki/${page.path}`}
      />
    </div>
  );
}
