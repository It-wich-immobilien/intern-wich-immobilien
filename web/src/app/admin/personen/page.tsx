// /admin/personen – invite people, see everyone with roles, last login, authenticator, recent changes.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { inviteAction, removeInviteAction } from "@/lib/admin/actions";
import { RoleCheckboxes } from "@/components/admin/RoleCheckboxes";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";
import { Check } from "lucide-react";

type User = {
  id: string; email: string; full_name: string | null; is_active: boolean; roles: string[]; is_test?: boolean; is_placeholder?: boolean;
  last_sign_in_at: string | null; has_mfa: boolean; changes_30d: number; last_change_at: string | null;
};
type Invite = { email: string; full_name: string | null; roles: string[]; added_at: string; added_by_name: string | null };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const { t, locale } = await getMessages();
  const ta = t.admin;
  const { ok, fehler } = await searchParams;
  const supabase = await createClient();
  const [{ data: users }, { data: invites }, { data: roleRows }] = await Promise.all([
    supabase.rpc("admin_users"),
    supabase.rpc("admin_invites"),
    supabase.from("roles").select("key"),
  ]);
  const roleKeys = ((roleRows ?? []) as { key: string }[]).map((r) => r.key);
  const roleName = (k: string) => t.roles[k as keyof typeof t.roles] ?? k;
  const fmt = (d: string | null) =>
    d ? new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }) : "–";

  return (
    <div className="space-y-8">
      {ok && <Alert kind="success">{ok === "invited" ? ta.invitedOk : ta.saved}</Alert>}
      {fehler && <Alert kind="error">{ta.errors[fehler as keyof typeof ta.errors] ?? ta.errors.generic}</Alert>}

      {/* Invite */}
      <form action={inviteAction} className="space-y-4 card p-4 md:p-6">
        <h2 className="font-semibold">{ta.invite.title}</h2>
        <p className="text-sm text-neutral-600">{ta.invite.intro}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <input name="full_name" required placeholder={ta.invite.name} className="rounded-md border border-neutral-300 px-3 py-2" />
          <input name="email" type="email" required placeholder={ta.invite.email} className="rounded-md border border-neutral-300 px-3 py-2" />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-neutral-700">{ta.roles}</p>
          <RoleCheckboxes keys={roleKeys} selected={[]} roles={t.roles} />
        </div>
        <div className="sm:w-64">
          <SubmitButton label={ta.invite.submit} pendingLabel={t.auth.pending} />
        </div>
      </form>

      {/* People */}
      <section className="overflow-x-auto card">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-4 py-2">{ta.col.person}</th>
              <th className="px-4 py-2">{ta.roles}</th>
              <th className="px-4 py-2">{ta.col.lastLogin}</th>
              <th className="px-4 py-2">{ta.col.mfa}</th>
              <th className="px-4 py-2">{ta.col.changes}</th>
              <th className="px-4 py-2">{ta.col.status}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {((users ?? []) as User[]).map((u) => (
              <tr key={u.id} className={u.is_active ? "" : "text-neutral-400"}>
                <td className="px-4 py-2">
                  <Link href={`/admin/personen/${u.id}`} className="font-medium text-neutral-900 hover:underline">
                    {u.full_name || u.email}
                    {u.is_test && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">{ta.testAccount}</span>}
                    {u.is_placeholder && <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-700">{ta.placeholder}</span>}
                  </Link>
                  <span className="block text-xs text-neutral-500">{u.email}</span>
                </td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.length === 0 && <span className="text-xs text-neutral-400">{roleName("everyone")}</span>}
                    {u.roles.map((r) => (
                      <span key={r} className={"rounded px-1.5 py-0.5 text-xs " + (r === "admin" ? "bg-neutral-900 text-white" : "bg-neutral-100")}>
                        {roleName(r)}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-2 whitespace-nowrap">{fmt(u.last_sign_in_at)}</td>
                <td className="px-4 py-2">{u.has_mfa ? <Check className="h-4 w-4 text-green-600" aria-label="ok" /> : <span className="text-amber-700">{ta.col.mfaMissing}</span>}</td>
                <td className="px-4 py-2 whitespace-nowrap">
                  {u.changes_30d}
                  {u.last_change_at && <span className="block text-xs text-neutral-500">{fmt(u.last_change_at)}</span>}
                </td>
                <td className="px-4 py-2">{u.is_active ? ta.active : <span className="font-medium text-red-700">{ta.inactive}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Open invitations */}
      <section className="card p-4 md:p-6">
        <h2 className="mb-3 font-semibold">{ta.invite.open}</h2>
        {((invites ?? []) as Invite[]).length === 0 ? (
          <p className="text-sm text-neutral-500">{ta.invite.none}</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-sm">
            {((invites ?? []) as Invite[]).map((i) => (
              <li key={i.email} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-medium">{i.full_name || i.email}</span>
                <span className="text-neutral-500">{i.email}</span>
                <span className="text-xs text-neutral-500">{i.roles.map(roleName).join(", ")}</span>
                <span className="text-xs text-neutral-400">
                  {ta.invite.by} {i.added_by_name ?? ta.system} · {fmt(i.added_at)}
                </span>
                <form action={removeInviteAction} className="ml-auto">
                  <input type="hidden" name="email" value={i.email} />
                  <button className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100">{ta.invite.remove}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
