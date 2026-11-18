// /wiki/neu?unter=<parentId>   – new page under a parent
// /wiki/neu?vorschlag=<id>      – continue an own pending suggestion for a new page
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { PageEditor } from "@/components/wiki/PageEditor";
import { Alert } from "@/components/ui/Alert";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ unter?: string; vorschlag?: string }> }) {
  const { t, locale } = await getMessages();
  const { unter, vorschlag } = await searchParams;
  const supabase = await createClient();

  let request: { id: string; parent_id: string; title: string; content_md: string } | null = null;
  if (vorschlag) {
    const { data } = await supabase
      .from("page_change_requests")
      .select("id, parent_id, title, content_md")
      .eq("id", vorschlag)
      .eq("kind", "new")
      .eq("status", "pending")
      .maybeSingle();
    request = data;
  }

  const parentId = request?.parent_id ?? unter;
  const { data: parent } = parentId
    ? await supabase.from("pages").select("id, title, path").eq("id", parentId).maybeSingle()
    : { data: null };

  if (!parent) {
    return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;
  }
  const { direct } = await getWikiRights(parent.id);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 md:p-10">
      <PageEditor
        t={t.wikiEdit}
        pending={t.auth.pending}
        locale={locale}
        direct={direct}
        mode="new"
        initialTitle={request?.title ?? ""}
        initialMarkdown={request?.content_md ?? ""}
        parentId={parent.id}
        folder={parent.id}
        requestId={request?.id}
        cancelHref={`/wiki/${parent.path}`}
        contextLabel={`${t.wikiEdit.newUnder}: ${parent.title}`}
      />
    </div>
  );
}
