// /admin/einsicht – who looked at which onOffice customer data (Objektdaten, Interessenten, Maklerbuch,
// Dateien …), when. Filter by person or property. Data from log_onoffice_view (migration 0028).
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";

type Row = { id: number; at: string; actor: string | null; actor_name: string | null; estate: string; what: string; detail: string | null };

export default async function CustomerDataViewsPage({ searchParams }: { searchParams: Promise<{ person?: string; objekt?: string; vor?: string }> }) {
  const { t, locale } = await getMessages();
  const ta = t.admin;
  const { person, objekt, vor } = await searchParams;
  const estate = /^\d{1,10}$/.test(objekt ?? "") ? objekt! : null;
  const supabase = await createClient();
  const [{ data }, { data: users }] = await Promise.all([
    supabase.rpc("admin_onoffice_views", { p_estate: estate, p_user: person || null, p_before: vor ? Number(vor) : null, p_limit: 200 }),
    supabase.rpc("admin_users"),
  ]);
  const rows = (data ?? []) as Row[];
  const people = (users ?? []) as { id: string; full_name: string | null; email: string }[];
  const ids = [...new Set(rows.map((r) => r.estate))];
  const { data: estates } = ids.length ? await supabase.from("onoffice_estates").select("id, objektnr, title").in("id", ids) : { data: [] };
  const name = new Map(((estates ?? []) as { id: string; objektnr: string | null; title: string | null }[]).map((e) => [e.id, `${e.objektnr ?? `#${e.id}`} · ${e.title ?? ""}`]));
  const areas = ta.act.onofficeAreas as Record<string, string>;
  const older = rows.length === 200 ? rows[rows.length - 1].id : null;
  const fmt = (s: string) =>
    new Date(s).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });
  const qs = (extra: Record<string, string>) =>
    new URLSearchParams({ ...(person ? { person } : {}), ...(estate ? { objekt: estate } : {}), ...extra }).toString();

  return (
    <div className="card space-y-4 p-4 md:p-6">
      <p className="text-sm text-neutral-600">{ta.views.intro}</p>
      <form className="flex flex-wrap items-center gap-2" action="/admin/einsicht">
        <select name="person" defaultValue={person ?? ""} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm">
          <option value="">{ta.allPeople}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name || p.email}
            </option>
          ))}
        </select>
        <input name="objekt" defaultValue={estate ?? ""} placeholder={ta.views.estatePh} inputMode="numeric" className="field w-36 py-1.5" />
        <button className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white">{ta.filter}</button>
      </form>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">{ta.views.none}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-neutral-500">
              <tr>
                <th className="py-2 pr-4 font-medium">{ta.views.when}</th>
                <th className="py-2 pr-4 font-medium">{ta.views.who}</th>
                <th className="py-2 pr-4 font-medium">{ta.views.estate}</th>
                <th className="py-2 font-medium">{ta.views.what}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-4 whitespace-nowrap text-neutral-500">{fmt(r.at)}</td>
                  <td className="py-2 pr-4">{r.actor_name ?? "–"}</td>
                  <td className="py-2 pr-4">
                    {r.estate === "0" ? (
                      "–" // WICH-24: the email list covers many properties
                    ) : (
                      <Link href={`/objekte/${r.estate}`} className="underline-offset-2 hover:underline">
                        {name.get(r.estate) ?? `#${r.estate}`}
                      </Link>
                    )}
                  </td>
                  <td className="py-2">
                    {areas[r.what] ?? r.what}
                    {r.detail && <span className="text-neutral-400"> · {r.detail}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {older && (
        <Link href={`/admin/einsicht?${qs({ vor: String(older) })}`} className="inline-block text-sm underline">
          {ta.older}
        </Link>
      )}
    </div>
  );
}
