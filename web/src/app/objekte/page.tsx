// /objekte – properties from onOffice (copy, refreshed every 15 min). Read only.
// Filters: search (title, Objekt-ID, street, place), status (default: everything except "Archiviert"),
// responsible person (Betreuer), Vermarktungsart. "Meine Objekte" = Betreuer = my onOffice user.
// The search also asks onOffice's quick search (address, owner name, external number) from 3 letters on.
// Every property shows its cover photo (Titelbild) like in onOffice – one onOffice call for the whole page.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2 } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { ARCHIVED, ESTATE_FIELDS, address, onofficeIdOf, onofficeState, onofficeUsers, type Estate } from "@/lib/onoffice/data";
import { SyncNote } from "@/components/onoffice/SyncNote";
import { GET, cached, onoffice, onofficeConfigured } from "@/lib/onoffice/client";
import { coverPictures } from "@/lib/onoffice/estate";
import { personStyles } from "@/lib/onoffice/style";
import { Building2 as NoPhoto } from "lucide-react";

// onOffice quick search → property IDs (live, read only)
async function quickSearch(q: string): Promise<string[]> {
  if (q.length < 3 || !onofficeConfigured()) return [];
  try {
    const d = await cached(`search:${q.toLowerCase()}`, () => onoffice(GET, "search", { input: q }, "estate"), 60_000);
    const ids = (d.records ?? []).map((r) => String((r.elements as Record<string, unknown> | undefined)?.id ?? r.id ?? "")).filter((x) => /^\d+$/.test(x));
    return [...new Set(ids)].slice(0, 200);
  } catch (err) {
    console.warn("[objekte] onOffice-Schnellsuche:", err instanceof Error ? err.message : err);
    return [];
  }
}

const PAGE = 100;
type Params = { q?: string; status?: string; betreuer?: string; art?: string; seite?: string };

export default async function EstatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { t, locale } = await getMessages();
  const to = t.onoffice;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const p = await searchParams;
  const q = (p.q ?? "").replace(/[,()*%"\\]/g, " ").trim().slice(0, 80);
  const [state, users, myId, found] = await Promise.all([onofficeState(), onofficeUsers(), onofficeIdOf(viewer.id), quickSearch(q)]);
  const status = (p.status ?? "").slice(0, 80); // "" = all except archived, "alle" = really all
  const betreuer = (p.betreuer ?? "").slice(0, 20);
  const art = (p.art ?? "").slice(0, 40);
  const page = Math.max(0, Number(p.seite) || 0);

  const supabase = await createClient();
  let query = supabase
    .from("onoffice_estates")
    .select(ESTATE_FIELDS, { count: "exact" })
    .order("id", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (q)
    query = query.or(
      `title.ilike.*${q}*,objektnr.ilike.*${q}*,street.ilike.*${q}*,city.ilike.*${q}*,zip.ilike.*${q}*${found.length ? `,id.in.(${found.join(",")})` : ""}`,
    );
  if (!status) query = query.or(`status.is.null,status.neq.${ARCHIVED}`);
  else if (status !== "alle") query = query.eq("status", status);
  if (betreuer) query = query.eq("user_id", betreuer);
  if (art) query = query.eq("vermarktungsart", art);
  const [{ data, count }, { data: statusRows }] = await Promise.all([
    query,
    supabase.from("onoffice_estates").select("status").not("status", "is", null).limit(5000),
  ]);
  const rows = (data ?? []) as Estate[];
  const total = count ?? rows.length;
  const statuses = [...new Set(((statusRows ?? []) as { status: string }[]).map((r) => r.status))].sort();
  const people = new Map(users.map((u) => [u.id, u.name ?? u.username ?? u.id]));
  const persons = personStyles(users);
  const covers = rows.length && onofficeConfigured()
    ? await coverPictures(rows.map((e) => e.id)).catch((err) => {
        console.warn("[objekte] Titelbilder:", err instanceof Error ? err.message : err);
        return new Map<string, string>();
      })
    : new Map<string, string>();
  const Cover = ({ id, cls }: { id: string; cls: string }) =>
    covers.get(id) ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={covers.get(id)} alt="" loading="lazy" className={`${cls} shrink-0 rounded-md bg-neutral-100 object-cover`} />
    ) : (
      <span className={`${cls} grid shrink-0 place-items-center rounded-md bg-neutral-100 text-neutral-300`}>
        <NoPhoto className="h-5 w-5" aria-hidden />
      </span>
    );
  const Person = ({ id }: { id: string | null }) => {
    const p = id ? persons.get(id) : null;
    return p ? (
      <span className="inline-flex items-center gap-1.5">
        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${p.tone.dot}`}>{p.initials}</span>
        {p.name}
      </span>
    ) : (
      <>{id ? people.get(id) ?? id : "–"}</>
    );
  };
  const money = (n: number | null, rent = false) =>
    n == null ? "–" : `${n.toLocaleString(locale === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 0 })} €${rent ? ` ${to.perMonth}` : ""}`;
  const pageLink = (n: number) => {
    const sp = new URLSearchParams(Object.entries(p).filter(([k, v]) => k !== "seite" && v) as [string, string][]);
    if (n) sp.set("seite", String(n));
    return `/objekte?${sp.toString()}`;
  };
  const statusTone = (s: string | null) =>
    /aktive vermarktung/i.test(s ?? "") ? "bg-green-50 text-green-700"
      : /reserviert|abschluss/i.test(s ?? "") ? "bg-amber-100 text-amber-900"
        : /verkauft|vermietet/i.test(s ?? "") ? "bg-brand/10 text-brand"
          : "bg-neutral-100 text-neutral-700";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Building2 className="h-6 w-6 text-brand" aria-hidden /> {to.estatesTitle}
        </h1>
        <p className="text-sm text-neutral-600">{to.estatesIntro}</p>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-2 p-3">
        <label className="text-xs text-neutral-500">
          {to.search}
          <input name="q" defaultValue={q} placeholder={to.searchPh} className="field mt-1 block w-56 py-1.5" />
        </label>
        <label className="text-xs text-neutral-500">
          {to.status}
          <select name="status" defaultValue={status} className="field mt-1 block py-1.5">
            <option value="">{to.notArchived}</option>
            <option value="alle">{to.all}</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {to.responsible}
          <select name="betreuer" defaultValue={betreuer} className="field mt-1 block py-1.5">
            <option value="">{to.everyone}</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name ?? u.username}
                {u.id === myId ? ` (${to.me})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {to.marketing}
          <select name="art" defaultValue={art} className="field mt-1 block py-1.5">
            <option value="">{to.all}</option>
            {["Kauf", "Miete", "Pacht", "Erbpacht"].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          {to.filter}
        </button>
        <Link href="/objekte" className="pb-1.5 text-sm text-neutral-500 underline">
          {to.reset}
        </Link>
        {myId && (
          <Link href={`/objekte?betreuer=${myId}`} className="pb-1.5 text-sm text-neutral-500 underline">
            {to.mine}
          </Link>
        )}
      </form>

      <p className="text-sm text-neutral-500">{to.count.replace("{n}", String(total))}</p>

      {/* Phone and half screen: cards (whole card opens the property) */}
      <ul className="grid gap-2 sm:grid-cols-2 lg:hidden">
        {rows.length === 0 && <li className="card p-4 text-sm text-neutral-500">{to.noEstates}</li>}
        {rows.map((e) => (
          <li key={e.id}>
            <Link href={`/objekte/${e.id}`} className="card flex h-full gap-3 p-3 transition-shadow hover:shadow-md">
            <Cover id={e.id} cls="h-20 w-24" />
            <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-neutral-500">{e.objektnr ?? e.id}</span>
              <span className={`rounded px-2 py-0.5 font-medium ${statusTone(e.status)}`}>{e.status ?? "–"}</span>
            </p>
            <p className="mt-1 font-medium">{e.title || address(e) || "–"}</p>
            <p className="mt-1 text-xs text-neutral-500">{address(e)}</p>
            <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-neutral-600">
              <span>{[e.objektart, e.vermarktungsart].filter(Boolean).join(" · ")}</span>
              <span>{e.vermarktungsart === "Miete" ? money(e.rent, true) : money(e.price)}</span>
              <Person id={e.user_id} />
            </p>
            </div>
            </Link>
          </li>
        ))}
      </ul>

      {/* Computer: table in its own scroll area (scrolls left/right and up/down, header stays visible) */}
      <div className="card hidden max-h-[75vh] overflow-auto lg:block">
        <table className="w-full min-w-[68rem] text-sm">
          <thead className="sticky top-0 z-10 bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500 shadow-[0_1px_0_0_var(--color-neutral-200)]">
            <tr>
              <th className="w-20 px-3 py-2" aria-label={to.cols.photo} />
              <th className="px-3 py-2">{to.cols.id}</th>
              <th className="px-3 py-2">{to.cols.title}</th>
              <th className="px-3 py-2">{to.cols.place}</th>
              <th className="px-3 py-2">{to.cols.kind}</th>
              <th className="px-3 py-2">{to.status}</th>
              <th className="px-3 py-2 text-right">{to.cols.price}</th>
              <th className="px-3 py-2">{to.responsible}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-neutral-500">
                  {to.noEstates}
                </td>
              </tr>
            )}
            {rows.map((e) => (
              <tr key={e.id} className="group hover:bg-neutral-50">
                <td className="py-1.5 pl-3">
                  <Link href={`/objekte/${e.id}`} tabIndex={-1}>
                    <Cover id={e.id} cls="h-12 w-16" />
                  </Link>
                </td>
                <td className="px-3 py-2 text-xs font-semibold text-neutral-500">
                  <Link href={`/objekte/${e.id}`} className="hover:underline">
                    {e.objektnr ?? e.id}
                  </Link>
                </td>
                <td className="px-3 py-2 font-medium">
                  <Link href={`/objekte/${e.id}`} className="text-neutral-900 group-hover:text-brand hover:underline">
                    {e.title || address(e) || "–"}
                  </Link>
                </td>
                <td className="px-3 py-2 text-neutral-600">{address(e) || "–"}</td>
                <td className="px-3 py-2 text-neutral-600">{[e.objektart, e.vermarktungsart].filter(Boolean).join(" · ") || "–"}</td>
                <td className="px-3 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusTone(e.status)}`}>{e.status ?? "–"}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{e.vermarktungsart === "Miete" ? money(e.rent, true) : money(e.price)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-neutral-600">
                  <Person id={e.user_id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > PAGE && (
        <div className="flex items-center gap-3 text-sm">
          {page > 0 && (
            <Link href={pageLink(page - 1)} className="underline">
              ← {to.prev}
            </Link>
          )}
          <span className="text-neutral-500">
            {page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} / {total}
          </span>
          {(page + 1) * PAGE < total && (
            <Link href={pageLink(page + 1)} className="underline">
              {to.next} →
            </Link>
          )}
        </div>
      )}
      <SyncNote state={state} t={to} locale={locale} />
    </div>
  );
}
