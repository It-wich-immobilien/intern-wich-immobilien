// /wiki/zugriff/<pageId> – who may see and edit a page; confidential areas.
// Normal pages: admins. Confidential areas: only their members (admins do not see them).
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { saveAccess, setConfidential } from "@/lib/wiki/access-actions";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";
import { Lock } from "lucide-react";

type Person = { id: string; full_name: string | null; email: string };

function Checkbox({ name, value, label, checked, hint }: { name: string; value: string; label: string; checked: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2 rounded px-2 py-1.5 hover:bg-neutral-50">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="mt-1 h-4 w-4" />
      <span>
        {label}
        {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
      </span>
    </label>
  );
}

export default async function AccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; fehler?: string }>;
}) {
  const { t } = await getMessages();
  const ta = t.wikiAccess;
  const { id } = await params;
  const { ok, fehler } = await searchParams;
  const rights = await getWikiRights(id);

  if (!rights.manageAccess) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;
  if (rights.vaultRoot && !rights.isVaultRoot) redirect(`/wiki/zugriff/${rights.vaultRoot}`);

  const supabase = await createClient();
  const [{ data: page }, { data: access }, { data: editors }, { data: roles }, { data: people }] = await Promise.all([
    supabase.from("pages").select("id, title, path").eq("id", id).maybeSingle(),
    supabase.from("page_access").select("role, user_id").eq("page_id", id),
    supabase.from("page_editors").select("role").eq("page_id", id),
    supabase.from("roles").select("key").order("key"),
    supabase.from("profiles").select("id, full_name, email").eq("is_active", true).order("full_name"),
  ]);
  if (!page) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;

  const accessRows = (access ?? []) as { role: string | null; user_id: string | null }[];
  const viewRoles = new Set(accessRows.map((a) => a.role).filter(Boolean));
  const viewUsers = new Set(accessRows.map((a) => a.user_id).filter(Boolean));
  const editorRoles = new Set(((editors ?? []) as { role: string }[]).map((e) => e.role));
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;
  const roleKeys = ((roles ?? []) as { key: string }[])
    .map((r) => r.key)
    .filter((k) => k !== "admin")
    .sort((a, b) => (a === "everyone" ? -1 : b === "everyone" ? 1 : roleName(a).localeCompare(roleName(b), "de")));
  const persons = (people ?? []) as Person[];
  const personLabel = (p: Person) => (p.full_name ? `${p.full_name} (${p.email})` : p.email);
  const isVault = rights.isVaultRoot;
  const errorText = fehler ? ta.errors[fehler as keyof typeof ta.errors] ?? ta.errors.generic : null;

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-neutral-200 bg-white p-6 md:p-8">
        <p className="text-sm text-neutral-500">
          <Link href={`/wiki/${page.path}`} className="hover:underline">
            ← {page.title}
          </Link>
        </p>
        <h1 className="mt-2 text-2xl font-bold">
          {isVault && <Lock className="mr-1 inline h-5 w-5 align-[-3px] text-red-700" aria-hidden />}
          {ta.title}: {page.title}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">{isVault ? ta.introVault : ta.intro}</p>
        <div className="mt-4 space-y-2">
          {ok && <Alert kind="success">{ta.saved}</Alert>}
          {errorText && <Alert kind="error">{errorText}</Alert>}
        </div>
      </div>

      {/* ---------- Normal page: roles, people, section editors ---------- */}
      {!isVault && (
        <form action={saveAccess} className="space-y-6 rounded-lg border border-neutral-200 bg-white p-6 md:p-8">
          <input type="hidden" name="page_id" value={page.id} />
          <fieldset>
            <legend className="font-semibold">{ta.viewRoles}</legend>
            <p className="mb-2 text-sm text-neutral-500">{ta.viewRolesHint}</p>
            <div className="grid gap-1 sm:grid-cols-2">
              {roleKeys.map((k) => (
                <Checkbox key={k} name="view_role" value={k} label={roleName(k)} checked={viewRoles.has(k)} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="font-semibold">{ta.viewUsers}</legend>
            <p className="mb-2 text-sm text-neutral-500">{ta.viewUsersHint}</p>
            <div className="grid max-h-64 gap-1 overflow-y-auto sm:grid-cols-2">
              {persons.map((p) => (
                <Checkbox key={p.id} name="view_user" value={p.id} label={personLabel(p)} checked={viewUsers.has(p.id)} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="font-semibold">{ta.editorRoles}</legend>
            <p className="mb-2 text-sm text-neutral-500">{ta.editorRolesHint}</p>
            <div className="grid gap-1 sm:grid-cols-2">
              {roleKeys
                .filter((k) => k !== "everyone")
                .map((k) => (
                  <Checkbox key={k} name="editor_role" value={k} label={roleName(k)} checked={editorRoles.has(k)} />
                ))}
            </div>
          </fieldset>
          <div className="border-t border-neutral-200 pt-4">
            <Checkbox name="children" value="on" label={ta.applyChildren} hint={ta.applyChildrenHint} checked={false} />
          </div>
          <div className="sm:w-64">
            <SubmitButton label={ta.save} pendingLabel={t.auth.pending} />
          </div>
        </form>
      )}

      {/* ---------- Confidential area: members ---------- */}
      {isVault && (
        <form action={saveAccess} className="space-y-4 rounded-lg border border-red-200 bg-white p-6 md:p-8">
          <input type="hidden" name="page_id" value={page.id} />
          <fieldset>
            <legend className="font-semibold">{ta.members}</legend>
            <p className="mb-2 text-sm text-neutral-500">{ta.membersHint}</p>
            <div className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
              {persons.map((p) => (
                <Checkbox key={p.id} name="view_user" value={p.id} label={personLabel(p)} checked={viewUsers.has(p.id)} />
              ))}
            </div>
          </fieldset>
          <div className="sm:w-64">
            <SubmitButton label={ta.save} pendingLabel={t.auth.pending} />
          </div>
        </form>
      )}

      {/* ---------- Make confidential / lift ---------- */}
      <form action={setConfidential} className="space-y-4 rounded-lg border border-red-300 bg-red-50 p-6 md:p-8">
        <input type="hidden" name="page_id" value={page.id} />
        <input type="hidden" name="on" value={isVault ? "0" : "1"} />
        <h2 className="flex items-center gap-2 text-lg font-semibold text-red-900"><Lock className="h-5 w-5" aria-hidden /> {isVault ? ta.liftTitle : ta.confidentialTitle}</h2>
        <p className="text-sm text-red-900">{isVault ? ta.liftText : ta.confidentialText}</p>
        {!isVault && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-red-900">{ta.members}</legend>
            <div className="grid max-h-72 gap-1 overflow-y-auto rounded border border-red-200 bg-white sm:grid-cols-2">
              {persons.map((p) => (
                <Checkbox key={p.id} name="member" value={p.id} label={personLabel(p)} checked={false} />
              ))}
            </div>
          </fieldset>
        )}
        <label className="flex items-start gap-2 text-sm font-medium text-red-900">
          <input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4" />
          {isVault ? ta.liftConfirm : ta.confidentialConfirm}
        </label>
        <div className="sm:w-72">
          <SubmitButton label={isVault ? ta.liftButton : ta.confidentialButton} pendingLabel={t.auth.pending} />
        </div>
        <p className="text-xs text-red-800">{ta.technicalNote}</p>
      </form>
    </div>
  );
}
