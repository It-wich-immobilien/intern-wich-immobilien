// /admin/personen/<id> – one person: roles, active/inactive, reset authenticator,
// which pages they can see, what they changed. (No AI usage, no chats – decision 18.11.)
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { resetMfaAction, setActiveAction, setPersonMetaAction, setRolesAction, unlockPlaceholderAction } from "@/lib/admin/actions";
import { startViewAs } from "@/lib/shell/actions";
import { RoleCheckboxes } from "@/components/admin/RoleCheckboxes";
import { ActivityList } from "@/components/admin/ActivityList";
import type { ActivityRow } from "@/lib/admin/activity";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";
import { Check, Eye } from "lucide-react";

type User = {
  id: string; email: string; full_name: string | null; is_active: boolean; roles: string[]; created_at: string;
  last_sign_in_at: string | null; has_mfa: boolean; changes_30d: number;
  onoffice_user_id: string | null; is_test: boolean; is_placeholder: boolean;
};
type PageRow = { id: string | null; path: string | null; title: string | null; hidden_count: number | null };

export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; fehler?: string }>;
}) {
  const { t, locale } = await getMessages();
  const ta = t.admin;
  const { id } = await params;
  const { ok, fehler } = await searchParams;
  const supabase = await createClient();
  // onOffice users from the copy (WICH-3.4) – to pick from instead of typing the ID
  const { data: ooRows } = await supabase.from("onoffice_users").select("id, username, name").order("name");
  const ooUsers = (ooRows ?? []) as { id: string; username: string | null; name: string | null }[];
  const [{ data: users }, { data: roleRows }, { data: pages }, { data: activity }, { data: me }] = await Promise.all([
    supabase.rpc("admin_users"),
    supabase.from("roles").select("key"),
    supabase.rpc("admin_user_pages", { p_user: id }),
    supabase.rpc("admin_activity", { p_user: id, p_before: null, p_limit: 50 }),
    supabase.auth.getClaims(),
  ]);
  const user = ((users ?? []) as User[]).find((u) => u.id === id);
  if (!user) return <Alert kind="error">{ta.errors.generic}</Alert>;
  const self = me?.claims?.sub === id;
  const roleKeys = ((roleRows ?? []) as { key: string }[]).map((r) => r.key);
  const pageRows = (pages ?? []) as PageRow[];
  const visible = pageRows.filter((p) => p.id);
  const hidden = pageRows.find((p) => !p.id)?.hidden_count ?? 0;
  const fmt = (d: string | null) =>
    d ? new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }) : "–";

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href="/admin/personen" className="text-neutral-500 hover:underline">
          ← {ta.tabs.people}
        </Link>
      </p>
      {user.is_placeholder && (
        <div className="card space-y-2 border-amber-300 bg-amber-50 p-4 md:p-6">
          <p className="font-semibold text-amber-900">{ta.placeholderTitle}</p>
          <p className="text-sm text-amber-900">{ta.placeholderText}</p>
          <form action={unlockPlaceholderAction}>
            <input type="hidden" name="user_id" value={user.id} />
            <button type="submit" className="btn btn-primary">
              {ta.unlock}
            </button>
          </form>
          <p className="text-xs text-amber-800">{ta.unlockHint}</p>
        </div>
      )}

      <div className="card p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-xl font-bold">
            {user.full_name || user.email}
            {user.is_test && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-900">{ta.testAccount}</span>}
            {user.is_placeholder && <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 align-middle text-xs font-medium text-neutral-700">{ta.placeholder}</span>}
          </h2>
          {!self && user.is_active && (
            <form action={startViewAs}>
              <input type="hidden" name="user_id" value={user.id} />
              <button type="submit" className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:border-brand hover:text-brand">
                <Eye className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden /> {ta.viewAs}
              </button>
            </form>
          )}
        </div>
        <p className="text-sm text-neutral-600">{user.email}</p>
        <p className="mt-2 text-sm text-neutral-600">
          {ta.col.lastLogin}: <b>{fmt(user.last_sign_in_at)}</b> · {ta.col.mfa}: <b>{user.has_mfa ? <Check className="inline h-4 w-4 text-green-600" aria-label="ok" /> : ta.col.mfaMissing}</b> ·{" "}
          {ta.registeredAt}: {fmt(user.created_at)} · {user.is_active ? ta.active : <b className="text-red-700">{ta.inactive}</b>}
        </p>
      </div>
      {ok && <Alert kind="success">{ta.saved}</Alert>}
      {fehler && <Alert kind="error">{ta.errors[fehler as keyof typeof ta.errors] ?? ta.errors.generic}</Alert>}

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Roles */}
        <form action={setRolesAction} className="space-y-3 card p-4 md:p-6">
          <input type="hidden" name="user_id" value={user.id} />
          <h3 className="font-semibold">{ta.roles}</h3>
          <p className="text-xs text-neutral-500">{ta.rolesHint}</p>
          <RoleCheckboxes keys={roleKeys} selected={user.roles} roles={t.roles} />
          <div className="sm:w-56">
            <SubmitButton label={ta.saveRoles} pendingLabel={t.auth.pending} />
          </div>
        </form>

        {/* Active / authenticator / onOffice */}
        <div className="space-y-4">
          <form action={setPersonMetaAction} className="space-y-3 card p-4 md:p-6">
            <input type="hidden" name="user_id" value={user.id} />
            <h3 className="font-semibold">{ta.metaTitle}</h3>
            <label className="block text-sm">
              {ta.onofficeUser}
              {ooUsers.length > 0 ? (
                <select name="onoffice_user_id" defaultValue={user.onoffice_user_id ?? ""} className="field mt-1 block w-full sm:w-72">
                  <option value="">—</option>
                  {ooUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name ?? u.username} (ID {u.id})
                    </option>
                  ))}
                </select>
              ) : (
                <input name="onoffice_user_id" defaultValue={user.onoffice_user_id ?? ""} className="field mt-1 block w-full sm:w-72" />
              )}
              <span className="mt-1 block text-xs text-neutral-500">{ta.onofficeHint}</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="is_test" defaultChecked={user.is_test} className="mt-0.5 h-4 w-4" /> {ta.isTest}
            </label>
            <div className="sm:w-56">
              <SubmitButton label={ta.saveMeta} pendingLabel={t.auth.pending} />
            </div>
          </form>
          {!self && (
            <form action={setActiveAction} className="space-y-2 card p-4 md:p-6">
              <input type="hidden" name="user_id" value={user.id} />
              <input type="hidden" name="active" value={user.is_active ? "0" : "1"} />
              <h3 className="font-semibold">{user.is_active ? ta.deactivateTitle : ta.activateTitle}</h3>
              <p className="text-xs text-neutral-500">{user.is_active ? ta.deactivateHint : ta.activateHint}</p>
              <div className="sm:w-56">
                <SubmitButton label={user.is_active ? ta.deactivate : ta.activate} pendingLabel={t.auth.pending} />
              </div>
            </form>
          )}
          {!self && user.has_mfa && (
            <form action={resetMfaAction} className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 md:p-6">
              <input type="hidden" name="user_id" value={user.id} />
              <h3 className="font-semibold">{ta.mfaTitle}</h3>
              <p className="text-xs text-amber-900">{ta.mfaHint}</p>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4" /> {ta.mfaConfirm}
              </label>
              <div className="sm:w-56">
                <SubmitButton label={ta.mfaButton} pendingLabel={t.auth.pending} />
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Pages this person can see */}
      <section className="card p-4 md:p-6">
        <h3 className="font-semibold">
          {ta.seesPages} ({visible.length})
        </h3>
        {hidden > 0 && <p className="mt-1 text-xs text-neutral-500">{ta.seesHidden.replace("{n}", String(hidden))}</p>}
        <div className="mt-3 columns-1 gap-6 text-sm md:columns-2 xl:columns-3">
          {visible.map((p) => (
            <Link key={p.id} href={`/wiki/${p.path}`} className="block break-inside-avoid py-0.5 hover:underline">
              <span className="text-neutral-400">{"· ".repeat((p.path ?? "").split("/").length - 1)}</span>
              {p.title}
            </Link>
          ))}
        </div>
      </section>

      {/* What this person did */}
      <section className="card p-4 md:p-6">
        <h3 className="mb-3 font-semibold">{ta.personActivity}</h3>
        <ActivityList rows={(activity ?? []) as ActivityRow[]} t={ta} roles={t.roles} locale={locale} />
      </section>
    </div>
  );
}
