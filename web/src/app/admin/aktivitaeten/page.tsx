// /admin/aktivitaeten – everything that was changed, with name and time; filter by person.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { ActivityList } from "@/components/admin/ActivityList";
import type { ActivityRow } from "@/lib/admin/activity";

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ person?: string; vor?: string }> }) {
  const { t, locale } = await getMessages();
  const ta = t.admin;
  const { person, vor } = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: users }] = await Promise.all([
    supabase.rpc("admin_activity", { p_user: person || null, p_before: vor ? Number(vor) : null, p_limit: 100 }),
    supabase.rpc("admin_users"),
  ]);
  const rows = (data ?? []) as ActivityRow[];
  const people = (users ?? []) as { id: string; full_name: string | null; email: string }[];
  const older = rows.length === 100 ? rows[rows.length - 1].id : null;

  return (
    <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
      <form className="flex flex-wrap items-center gap-2" action="/admin/aktivitaeten">
        <select name="person" defaultValue={person ?? ""} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm">
          <option value="">{ta.allPeople}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name || p.email}
            </option>
          ))}
        </select>
        <button className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white">{ta.filter}</button>
        <span className="text-xs text-neutral-500">{ta.activityHint}</span>
      </form>
      <ActivityList rows={rows} t={ta} roles={t.roles} locale={locale} />
      {older && (
        <Link href={`/admin/aktivitaeten?${person ? `person=${person}&` : ""}vor=${older}`} className="inline-block text-sm underline">
          {ta.older}
        </Link>
      )}
    </div>
  );
}
