// /team – who does what at Wich Immobilien. Visible for everyone (decision Caleb, 20.11.2026).
// Name, roles, email, linked onOffice user. Filter by role, search by name. Test accounts only for admins.
// The access role "Admin" is only shown to admins (decision Caleb, 23.11.2026) – for everyone else it's not a
// job, just a technical right, and seeing it only raises questions. Job roles (Verkauf, Organisation, …) stay visible.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Mail, Users } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";

type Member = { id: string; name: string; email: string; roles: string[]; onoffice_user: string | null; is_test: boolean; is_placeholder: boolean };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ rolle?: string; q?: string }> }) {
  const { t } = await getMessages();
  const tm = t.team;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { rolle: rolleParam = "", q = "" } = await searchParams;
  const rolle = !(viewer.isAdmin && viewer.viewAdmin) && rolleParam === "admin" ? "" : rolleParam;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("team_directory");
  if (error) console.error(`[team] ${error.message}`);
  const seesAdmin = viewer.isAdmin && viewer.viewAdmin; // "Ansicht als" a colleague shows it like they see it
  const HIDDEN_FOR_STAFF = ["admin"];
  const all = ((data ?? []) as Member[]).map((m) =>
    seesAdmin ? m : { ...m, roles: m.roles.filter((r) => !HIDDEN_FOR_STAFF.includes(r)) },
  );
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;

  // roles with number of people (for the filter chips)
  const counts = new Map<string, number>();
  for (const m of all) for (const r of m.roles) counts.set(r, (counts.get(r) ?? 0) + 1);
  const roles = [...counts].sort((a, b) => roleName(a[0]).localeCompare(roleName(b[0])));

  const needle = q.trim().toLowerCase();
  const list = all.filter(
    (m) => (!rolle || m.roles.includes(rolle)) && (!needle || m.name.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle)),
  );
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0]?.toUpperCase())
      .join("");
  const chip = (value: string, label: string, n?: number) => (
    <Link
      key={value || "all"}
      href={`/team${value ? `?rolle=${value}` : ""}`}
      className={
        "rounded-full px-3 py-1 text-sm font-medium transition-colors " +
        (rolle === value ? "bg-brand text-white" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200")
      }
    >
      {label}
      {n != null && <span className="ml-1 opacity-70">{n}</span>}
    </Link>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Users className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
        </h1>
        <p className="text-sm text-neutral-600">{seesAdmin ? tm.intro : tm.introStaff}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {chip("", tm.all, all.length)}
        {roles.map(([r, n]) => chip(r, roleName(r), n))}
      </div>

      <form method="get" className="flex gap-2">
        {rolle && <input type="hidden" name="rolle" value={rolle} />}
        <input name="q" defaultValue={q} placeholder={tm.searchPh} className="field w-full sm:w-72" />
        <button type="submit" className="btn btn-secondary">
          {tm.search}
        </button>
      </form>

      {list.length === 0 ? (
        <p className="card p-6 text-sm text-neutral-500">{tm.empty}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((m) => (
            <li key={m.id} className={"card flex gap-3 p-4 " + (m.id === viewer.id ? "ring-2 ring-brand/30" : "")}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand/10 text-sm font-semibold text-brand" aria-hidden>
                {initials(m.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {m.name}
                  {m.id === viewer.id && <span className="ml-2 text-xs font-normal text-neutral-500">({tm.you})</span>}
                  {m.is_test && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-normal text-amber-900">Test</span>}
                  {m.is_placeholder && <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-normal text-neutral-600">{tm.notYet}</span>}
                </p>
                {m.roles.length > 0 ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.roles.map((r) => (
                      <li key={r} className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                        {roleName(r)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-neutral-400">{tm.noRole}</p>
                )}
                <a href={`mailto:${m.email}`} className="mt-2 flex items-center gap-1.5 truncate text-sm text-neutral-600 hover:text-brand">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden /> {m.email}
                </a>
                {m.onoffice_user && <p className="mt-1 text-xs text-neutral-500">{tm.onoffice.replace("{name}", m.onoffice_user)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {viewer.isAdmin && (
        <p className="text-xs text-neutral-500">
          {tm.adminHint}{" "}
          <Link href="/admin/personen" className="underline">
            Admin → Personen
          </Link>
        </p>
      )}
    </div>
  );
}
