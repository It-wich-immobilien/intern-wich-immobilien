// /wiki/verschieben/<pageId> – move a page somewhere else in the tree (form; works on phones).
// On a computer, admins can also drag pages in the tree ("⇅ Seiten ordnen").
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { listPages } from "@/lib/wiki/queries";
import { buildTree, type TreeNode } from "@/lib/wiki/tree";
import { getWikiRights } from "@/lib/wiki/permissions";
import { movePageForm } from "@/lib/wiki/move-actions";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

export default async function MovePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fehler?: string }>;
}) {
  const { t } = await getMessages();
  const tm = t.wikiMove;
  const { id } = await params;
  const { fehler } = await searchParams;
  const rights = await getWikiRights(id);
  if (!rights.direct) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;

  const pages = await listPages();
  const page = pages.find((p) => p.id === id);
  if (!page) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;

  // Possible targets: every page except this one and its subpages, indented like the tree
  const options: { id: string; label: string }[] = [];
  const walk = (nodes: TreeNode[], depth: number) => {
    for (const n of nodes) {
      if (n.id === id) continue;
      options.push({ id: n.id, label: `${"   ".repeat(depth)}${depth ? "└ " : ""}${n.title}` });
      walk(n.children, depth + 1);
    }
  };
  walk(buildTree(pages), 0);
  const errorText = fehler ? tm.errors[fehler as keyof typeof tm.errors] ?? tm.errors.generic : null;

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 md:p-8">
      <p className="text-sm text-neutral-500">
        <Link href={`/wiki/${page.path}`} className="hover:underline">
          ← {page.title}
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-bold">
        {tm.title}: {page.title}
      </h1>
      <p className="mt-1 text-sm text-neutral-600">{tm.intro}</p>
      {errorText && (
        <div className="mt-4">
          <Alert kind="error">{errorText}</Alert>
        </div>
      )}
      <form action={movePageForm} className="mt-6 max-w-xl space-y-4">
        <input type="hidden" name="page_id" value={page.id} />
        <div>
          <label htmlFor="parent_id" className="mb-1 block text-sm font-medium text-neutral-700">
            {tm.newParent}
          </label>
          <select
            id="parent_id"
            name="parent_id"
            defaultValue={page.parent_id ?? ""}
            className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2"
          >
            {rights.isAdmin && <option value="">{tm.topLevel}</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-neutral-700">{tm.position}</legend>
          <label className="mr-6 inline-flex items-center gap-2">
            <input type="radio" name="where" value="start" /> {tm.atStart}
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="where" value="end" defaultChecked /> {tm.atEnd}
          </label>
        </fieldset>
        <p className="text-xs text-neutral-500">{tm.redirectHint}</p>
        <div className="sm:w-64">
          <SubmitButton label={tm.submit} pendingLabel={t.auth.pending} />
        </div>
      </form>
    </div>
  );
}
