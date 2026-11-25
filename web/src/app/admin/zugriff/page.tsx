// /admin/zugriff – who sees what: every page with "visible to" and section editors.
// Changing access: "Ändern" opens the page's access settings (only admins can change access).
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Lock } from "lucide-react";

type Row = {
  id: string; parent_id: string | null; path: string; title: string; status: string; confidential: boolean;
  view_roles: string[]; view_users: string[]; editor_roles: string[];
};

export default async function AccessOverview() {
  const { t } = await getMessages();
  const ta = t.admin;
  const supabase = await createClient();
  const [{ data }, { data: hiddenVaults }] = await Promise.all([supabase.rpc("admin_page_access"), supabase.rpc("admin_hidden_vaults")]);
  const rows = (data ?? []) as Row[];
  const roleName = (k: string) => t.roles[k as keyof typeof t.roles] ?? k;

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">{ta.accessIntro}</p>
      {Number(hiddenVaults) > 0 && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          <Lock className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> {ta.hiddenVaults.replace("{n}", String(hiddenVaults))}
        </p>
      )}
      <div className="overflow-x-auto card">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-4 py-2">{ta.col.page}</th>
              <th className="px-4 py-2">{ta.col.visibleTo}</th>
              <th className="px-4 py-2">{ta.col.editors}</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((r) => {
              const depth = r.path.split("/").length - 1;
              return (
                <tr key={r.id}>
                  <td className="px-4 py-1.5" style={{ paddingLeft: 16 + depth * 18 }}>
                    <Link href={`/wiki/${r.path}`} className={depth === 0 ? "font-semibold hover:underline" : "hover:underline"}>
                      {r.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />}
                      {r.title}
                    </Link>
                  </td>
                  <td className="px-4 py-1.5">
                    {[...r.view_roles.map(roleName), ...r.view_users].join(", ") || <span className="text-amber-700">{ta.onlyAdmins}</span>}
                  </td>
                  <td className="px-4 py-1.5 text-neutral-600">{r.editor_roles.map(roleName).join(", ")}</td>
                  <td className="px-4 py-1.5 text-right">
                    <Link href={`/wiki/zugriff/${r.id}`} className="rounded border border-neutral-300 px-2 py-0.5 text-xs hover:bg-neutral-100">
                      {ta.change}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
