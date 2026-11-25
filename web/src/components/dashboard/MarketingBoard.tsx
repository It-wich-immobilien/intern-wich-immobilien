// "Marketing" section of the dashboard (WICH-3.5) – for the roles Marketing and Geschäftsführung.
// First version with what onOffice has (Caleb, 20.11.2026) – then refined with the marketing team's answers.
//  • Numbers: properties in active marketing, too few photos, texts missing, not on the homepage, portal inquiries
//  • Exposé check: every property in active marketing – photos, texts, homepage, inquiries (problems first)
//  • Most portal inquiries (from the onOffice statistics)
//  • New properties of the last 30 days
import Link from "next/link";
import { Camera, Check, Megaphone, Sparkles, TrendingUp, X } from "lucide-react";
import type { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { ARCHIVED, type OnOfficeUser } from "@/lib/onoffice/data";
import { berlinDay, personStyles } from "@/lib/onoffice/style";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { officeEstates, photoCounts, statSums } from "@/lib/onoffice/office";

type M = Awaited<ReturnType<typeof getMessages>>["t"];
type EstateLite = { id: string; objektnr: string | null; title: string | null; status: string | null; user_id: string | null; created_on: string | null };

const MIN_PHOTOS = 5; // fewer → "zu wenige Fotos"
const MIN_TEXT = 100; // characters – shorter → counts as missing

export async function MarketingBoard({ users, t }: { users: OnOfficeUser[]; t: M }) {
  const tm = t.today.marketing;
  const persons = personStyles(users);
  const supabase = await createClient();
  const today = berlinDay(new Date().toISOString());
  const since = new Date(Date.now() - 30 * 86400000).toLocaleDateString("sv-SE");

  const { data: estateData } = await supabase.from("onoffice_estates").select("id, objektnr, title, status, user_id, created_on").limit(5000);
  const estates = ((estateData ?? []) as EstateLite[]).filter((e) => e.status !== ARCHIVED);
  const active = estates.filter((e) => /aktive vermarktung/i.test(e.status ?? ""));
  const fresh = estates.filter((e) => e.created_on && e.created_on >= since).sort((a, b) => (b.created_on ?? "").localeCompare(a.created_on ?? ""));
  const watch = [...new Set([...active, ...fresh].map((e) => e.id))];

  const on = onofficeConfigured();
  const warn = (what: string) => (err: unknown) => {
    console.warn(`[onOffice] Marketing ${what}:`, err instanceof Error ? err.message : err);
    return null;
  };
  const [office, photos, stats] = await Promise.all([
    on ? officeEstates().catch(warn("Felder")) : Promise.resolve(null),
    on && watch.length ? photoCounts(watch).catch(warn("Fotos")) : Promise.resolve(null),
    on && active.length ? statSums(active.map((e) => e.id)).catch(warn("Statistik")) : Promise.resolve(null),
  ]);

  const label = (e: EstateLite) => `${e.objektnr ?? `#${e.id}`}${e.title ? ` · ${e.title}` : ""}`;
  const rows = active.map((e) => {
    const o = office?.get(e.id);
    const nPhotos = photos?.get(e.id) ?? null;
    const texts = o?.texts ?? [];
    const textsOk = texts.length ? texts.every((x) => x.length >= MIN_TEXT) : null;
    const issues = [nPhotos != null && nPhotos < MIN_PHOTOS, textsOk === false, o?.homepage === false].filter(Boolean).length;
    return { e, o, nPhotos, texts, textsOk, issues, inquiries: stats?.get(e.id)?.inquiries ?? null };
  });
  rows.sort((a, b) => b.issues - a.issues || (b.inquiries ?? -1) - (a.inquiries ?? -1));
  const fewPhotos = rows.filter((r) => r.nPhotos != null && r.nPhotos < MIN_PHOTOS).length;
  const noTexts = rows.filter((r) => r.textsOk === false).length;
  const notOnHomepage = rows.filter((r) => r.o?.homepage === false).length;
  const inquiriesTotal = stats ? rows.reduce((s, r) => s + (r.inquiries ?? 0), 0) : null;
  const top = rows.filter((r) => (r.inquiries ?? 0) > 0).sort((a, b) => (b.inquiries ?? 0) - (a.inquiries ?? 0)).slice(0, 6);
  const maxInq = Math.max(1, ...top.map((r) => r.inquiries ?? 0));

  const tiles = [
    { label: tm.active, value: active.length, tone: "" },
    { label: tm.fewPhotos.replace("{n}", String(MIN_PHOTOS)), value: photos ? fewPhotos : "–", tone: fewPhotos ? "text-amber-800" : "" },
    { label: tm.textsMissing, value: office ? noTexts : "–", tone: noTexts ? "text-amber-800" : "" },
    { label: tm.notHomepage, value: office ? notOnHomepage : "–", tone: notOnHomepage ? "text-amber-800" : "" },
    { label: tm.inquiries, value: inquiriesTotal ?? "–", tone: "" },
  ];
  const Ok = ({ ok }: { ok: boolean | null }) =>
    ok == null ? <span className="text-neutral-300">–</span> : ok ? <Check className="mx-auto h-4 w-4 text-green-600" aria-hidden /> : <X className="mx-auto h-4 w-4 text-red-500" aria-hidden />;
  const Badge = ({ userId }: { userId: string | null }) => {
    const p = userId ? persons.get(userId) : null;
    return p ? (
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${p.tone.dot}`} title={p.name}>
        {p.initials}
      </span>
    ) : null;
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Megaphone className="h-5 w-5 text-brand" aria-hidden /> {tm.title}
        </h2>
        <p className="text-sm text-neutral-600">{tm.intro}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {tiles.map((x) => (
          <div key={x.label} className="card p-4">
            <p className="text-sm text-neutral-600">{x.label}</p>
            <p className={`mt-1 text-3xl font-bold tabular-nums ${x.tone}`}>{x.value}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* exposé check */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <Camera className="h-4 w-4 text-neutral-500" aria-hidden /> {tm.check}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">{tm.checkHint.replace("{p}", String(MIN_PHOTOS)).replace("{t}", String(MIN_TEXT))}</p>
          {rows.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">{tm.noActive}</p>
          ) : (
            <div className="mt-2 max-h-[28rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white text-xs text-neutral-500 dark:bg-neutral-900">
                  <tr>
                    <th className="py-1.5 pr-2 text-left font-medium">{tm.estate}</th>
                    <th className="px-2 py-1.5 text-center font-medium">{tm.photos}</th>
                    <th className="px-2 py-1.5 text-center font-medium">{tm.texts}</th>
                    <th className="px-2 py-1.5 text-center font-medium">{tm.homepage}</th>
                    <th className="px-2 py-1.5 text-right font-medium">{tm.inquiriesShort}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {rows.map((r) => (
                    <tr key={r.e.id} className={r.issues ? "bg-amber-50/40" : ""}>
                      <td className="max-w-0 py-1.5 pr-2">
                        <span className="flex items-center gap-1.5">
                          <Badge userId={r.e.user_id} />
                          <Link href={`/objekte/${r.e.id}?tab=files`} className="truncate hover:underline">
                            {label(r.e)}
                          </Link>
                        </span>
                      </td>
                      <td className={"px-2 py-1.5 text-center tabular-nums " + (r.nPhotos != null && r.nPhotos < MIN_PHOTOS ? "font-semibold text-red-700" : "")}>{r.nPhotos ?? "–"}</td>
                      <td className="px-2 py-1.5 text-center" title={r.texts.map((x) => `${x.label}: ${x.length}`).join(" · ")}>
                        <Ok ok={r.textsOk} />
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <Ok ok={r.o?.homepage ?? null} />
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.inquiries ?? "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {/* most inquiries */}
          <div className="card p-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <TrendingUp className="h-4 w-4 text-neutral-500" aria-hidden /> {tm.topInquiries}
            </h3>
            {!stats ? (
              <p className="mt-2 text-sm text-amber-800">{tm.statsUnavailable}</p>
            ) : top.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-500">{tm.noInquiries}</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {top.map((r) => (
                  <li key={r.e.id}>
                    <div className="flex justify-between gap-2">
                      <Link href={`/objekte/${r.e.id}?tab=stats`} className="min-w-0 truncate hover:underline">
                        {label(r.e)}
                      </Link>
                      <b className="tabular-nums">{r.inquiries}</b>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-neutral-100">
                      <div className="h-full rounded-full bg-brand/70" style={{ width: `${((r.inquiries ?? 0) / maxInq) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* new properties */}
          <div className="card p-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <Sparkles className="h-4 w-4 text-amber-500" aria-hidden /> {tm.fresh}
            </h3>
            {fresh.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-500">{tm.noFresh}</p>
            ) : (
              <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                {fresh.slice(0, 10).map((e) => {
                  const n = photos?.get(e.id);
                  return (
                    <li key={e.id} className="flex items-center gap-2 py-1.5">
                      <span className="w-12 shrink-0 text-xs tabular-nums text-neutral-500">{e.created_on === today ? t.today.todayLabel : `${e.created_on!.slice(8, 10)}.${e.created_on!.slice(5, 7)}.`}</span>
                      <Link href={`/objekte/${e.id}`} className="min-w-0 flex-1 truncate hover:underline">
                        {label(e)}
                      </Link>
                      <span className="shrink-0 text-xs text-neutral-500">{e.status}</span>
                      {n != null && <span className={"shrink-0 text-xs " + (n < MIN_PHOTOS ? "text-red-700" : "text-neutral-500")}><Camera className="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />{n}</span>}
                      <Badge userId={e.user_id} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
