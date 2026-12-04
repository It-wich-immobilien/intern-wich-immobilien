// /kennzahlen – marketing KPIs for admins (WICH-7.5, Caleb 04.12.2026).
// Shows what the server jobs store every night: Meta ads (kennzahlen_meta.py, 0056) and VibeTrack leads
// (kennzahlen_vibetrack.py, 0057), joined in the views of 0058:
//   kennzahlen_monat (per month), kennzahlen_kampagnen (per Meta campaign), kennzahlen_anzeigen (per ad, with its text).
// Admins only: the views use the reader's rights (security_invoker) and the tables allow admins only.
// No personal data anywhere: totals per month, campaign and ad.
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownUp, Info, TrendingUp } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { Alert } from "@/components/ui/Alert";

type Monat = {
  monat: string;
  ausgaben: number;
  meta_leads: number;
  verkaeufer_leads: number;
  verkaeufer_leads_meta: number;
  kaeufer_leads: number;
  bewerbungen: number;
  kosten_je_meta_lead: number | null;
  kosten_je_verkaeufer_lead_meta: number | null;
};
type Kampagne = {
  campaign_id: string;
  campaign_name: string | null;
  erster_tag: string;
  letzter_tag: string;
  ausgaben: number;
  verkaeufer_leads: number;
  kaeufer_leads: number;
  bewerbungen: number;
  kosten_je_verkaeufer_lead: number | null;
  kosten_je_kaeufer_lead: number | null;
  kosten_je_bewerbung: number | null;
};
type Anzeige = {
  ad_id: string;
  ad_name: string | null;
  campaign_name: string | null;
  status: string | null;
  title: string | null;
  body: string | null;
  ausgaben: number;
  klickrate_prozent: number | null;
  verkaeufer_leads: number;
  kaeufer_leads: number;
  kosten_je_verkaeufer_lead: number | null;
  letzter_tag: string;
};

// sort options of the campaign table (?sort=…), like a dict of "key → (column, ascending)"
const SORTS = {
  ausgaben: { col: "ausgaben", asc: false },
  verkaeufer: { col: "verkaeufer_leads", asc: false },
  kosten: { col: "kosten_je_verkaeufer_lead", asc: true },
} as const;
type SortKey = keyof typeof SORTS;

export default async function KennzahlenPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { t, locale } = await getMessages();
  const tk = t.kennzahlen;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  if (!(viewer.isAdmin && viewer.viewAdmin)) {
    return <p className="card mx-auto max-w-3xl p-4 text-sm text-neutral-600">{tk.adminOnly}</p>;
  }
  const { sort: sortParam } = await searchParams;
  const sort: SortKey = sortParam && sortParam in SORTS ? (sortParam as SortKey) : "ausgaben";

  const supabase = await createClient();
  let kampagnenQuery = supabase.from("kennzahlen_kampagnen").select("*");
  if (sort === "kosten") kampagnenQuery = kampagnenQuery.gt("verkaeufer_leads", 0); // only campaigns that brought sellers
  const [monatRes, kampRes, adRes, metaStand, vtStand] = await Promise.all([
    supabase.from("kennzahlen_monat").select("*").order("monat", { ascending: false }).limit(13),
    kampagnenQuery.order(SORTS[sort].col, { ascending: SORTS[sort].asc, nullsFirst: false }).limit(20),
    supabase.from("kennzahlen_anzeigen").select("*").gt("verkaeufer_leads", 0)
      .order("verkaeufer_leads", { ascending: false }).order("ausgaben", { ascending: true }).limit(15),
    supabase.from("meta_ads_daily").select("day").order("day", { ascending: false }).limit(1),
    supabase.from("vibetrack_conversions").select("ts").order("ts", { ascending: false }).limit(1),
  ]);
  if (monatRes.error || kampRes.error || adRes.error) return <Alert kind="error">{tk.loadError}</Alert>;
  const monate = (monatRes.data ?? []) as Monat[];
  const kampagnen = (kampRes.data ?? []) as Kampagne[];
  const anzeigen = (adRes.data ?? []) as Anzeige[];

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number | null | undefined) =>
    n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const num = (n: number | null | undefined) => (n == null ? "–" : Number(n).toLocaleString(loc));
  const month = (d: string) => new Date(d).toLocaleDateString(loc, { month: "short", year: "numeric", timeZone: "UTC" });
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });

  // tiles: last 3 months (incl. the current one) compared with the 3 months before
  const sum = (rows: Monat[], k: keyof Monat) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const jetzt = monate.slice(0, 3);
  const vorher = monate.slice(3, 6);
  const kpl = (rows: Monat[]) => {
    const l = sum(rows, "verkaeufer_leads_meta");
    return l > 0 ? sum(rows, "ausgaben") / l : null;
  };
  const tiles = [
    { label: tk.tiles.spend, now: eur(sum(jetzt, "ausgaben")), before: eur(sum(vorher, "ausgaben")) },
    { label: tk.tiles.sellerLeads, now: num(sum(jetzt, "verkaeufer_leads")), before: num(sum(vorher, "verkaeufer_leads")) },
    { label: tk.tiles.costPerSeller, now: eur(kpl(jetzt)), before: eur(kpl(vorher)) },
    { label: tk.tiles.buyerLeads, now: num(sum(jetzt, "kaeufer_leads")), before: num(sum(vorher, "kaeufer_leads")) },
    { label: tk.tiles.applications, now: num(sum(jetzt, "bewerbungen")), before: num(sum(vorher, "bewerbungen")) },
  ];

  const th = "px-3 py-2 text-left font-medium";
  const thr = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-2";
  const tdr = "px-3 py-2 text-right tabular-nums";
  const sortLink = (key: SortKey, label: string) => (
    <Link
      href={`/kennzahlen?sort=${key}#kampagnen`}
      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-sm ${sort === key ? "bg-brand text-white" : "border border-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <TrendingUp className="h-6 w-6 text-brand" aria-hidden /> {tk.title}
        </h1>
        <p className="text-sm text-neutral-600">{tk.intro}</p>
        <p className="text-xs text-neutral-500">
          {tk.dataState
            .replace("{meta}", metaStand.data?.[0]?.day ? day(metaStand.data[0].day) : "–")
            .replace("{vt}", vtStand.data?.[0]?.ts ? day(vtStand.data[0].ts) : "–")}
        </p>
      </header>

      {/* tiles */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{tk.tiles.heading}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {tiles.map((x) => (
            <div key={x.label} className="card p-4">
              <p className="text-xs text-neutral-500">{x.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{x.now}</p>
              <p className="mt-1 text-xs text-neutral-500">{tk.tiles.before.replace("{value}", x.before)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* per month */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{tk.months.heading}</h2>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900">
              <tr>
                <th className={th}>{tk.months.month}</th>
                <th className={thr}>{tk.cols.spend}</th>
                <th className={thr}>{tk.cols.metaLeads}</th>
                <th className={thr}>{tk.cols.sellerLeads}</th>
                <th className={thr}>{tk.cols.sellerLeadsMeta}</th>
                <th className={thr}>{tk.cols.buyerLeads}</th>
                <th className={thr}>{tk.cols.applications}</th>
                <th className={thr}>{tk.cols.costPerSellerMeta}</th>
              </tr>
            </thead>
            <tbody>
              {monate.map((m) => (
                <tr key={m.monat} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                  <td className={td}>{month(m.monat)}</td>
                  <td className={tdr}>{eur(m.ausgaben)}</td>
                  <td className={tdr}>{num(m.meta_leads)}</td>
                  <td className={tdr}>{num(m.verkaeufer_leads)}</td>
                  <td className={tdr}>{num(m.verkaeufer_leads_meta)}</td>
                  <td className={tdr}>{num(m.kaeufer_leads)}</td>
                  <td className={tdr}>{num(m.bewerbungen)}</td>
                  <td className={`${tdr} font-medium`}>{eur(m.kosten_je_verkaeufer_lead_meta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex items-start gap-1.5 text-xs text-neutral-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {tk.months.note}
        </p>
      </section>

      {/* per campaign */}
      <section id="kampagnen" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{tk.campaigns.heading}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <ArrowDownUp className="h-4 w-4 text-neutral-500" aria-hidden />
            {sortLink("ausgaben", tk.campaigns.sortSpend)}
            {sortLink("verkaeufer", tk.campaigns.sortSellers)}
            {sortLink("kosten", tk.campaigns.sortCost)}
          </div>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900">
              <tr>
                <th className={th}>{tk.campaigns.campaign}</th>
                <th className={th}>{tk.campaigns.period}</th>
                <th className={thr}>{tk.cols.spend}</th>
                <th className={thr}>{tk.cols.sellerLeads}</th>
                <th className={thr}>{tk.cols.costPerSeller}</th>
                <th className={thr}>{tk.cols.buyerLeads}</th>
                <th className={thr}>{tk.cols.costPerBuyer}</th>
                <th className={thr}>{tk.cols.applications}</th>
              </tr>
            </thead>
            <tbody>
              {kampagnen.map((c) => (
                <tr key={c.campaign_id} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                  <td className={`${td} max-w-xs`}>{c.campaign_name ?? c.campaign_id}</td>
                  <td className={`${td} whitespace-nowrap text-xs text-neutral-500`}>{day(c.erster_tag)} – {day(c.letzter_tag)}</td>
                  <td className={tdr}>{eur(c.ausgaben)}</td>
                  <td className={tdr}>{num(c.verkaeufer_leads)}</td>
                  <td className={`${tdr} font-medium`}>{eur(c.kosten_je_verkaeufer_lead)}</td>
                  <td className={tdr}>{num(c.kaeufer_leads)}</td>
                  <td className={tdr}>{eur(c.kosten_je_kaeufer_lead)}</td>
                  <td className={tdr}>{num(c.bewerbungen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* per ad, with its text */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{tk.ads.heading}</h2>
        <p className="text-sm text-neutral-600">{tk.ads.intro}</p>
        <div className="space-y-3">
          {anzeigen.map((a) => (
            <article key={a.ad_id} className="card space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{a.title || a.ad_name || a.ad_id}</p>
                  <p className="text-xs text-neutral-500">
                    {a.campaign_name} · {a.ad_name} · {tk.ads.lastDay.replace("{day}", day(a.letzter_tag))}
                  </p>
                </div>
                <dl className="flex flex-wrap gap-4 text-sm">
                  <div><dt className="text-xs text-neutral-500">{tk.cols.spend}</dt><dd className="tabular-nums">{eur(a.ausgaben)}</dd></div>
                  <div><dt className="text-xs text-neutral-500">{tk.cols.sellerLeads}</dt><dd className="tabular-nums">{num(a.verkaeufer_leads)}</dd></div>
                  <div><dt className="text-xs text-neutral-500">{tk.cols.costPerSeller}</dt><dd className="font-semibold tabular-nums">{eur(a.kosten_je_verkaeufer_lead)}</dd></div>
                  <div><dt className="text-xs text-neutral-500">{tk.cols.ctr}</dt><dd className="tabular-nums">{a.klickrate_prozent == null ? "–" : `${num(a.klickrate_prozent)} %`}</dd></div>
                </dl>
              </div>
              {a.body && (
                <details className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                  <summary className="cursor-pointer text-xs text-neutral-500">{tk.ads.showText}</summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{a.body}</p>
                </details>
              )}
            </article>
          ))}
          {anzeigen.length === 0 && <p className="card p-4 text-sm text-neutral-600">{tk.ads.none}</p>}
        </div>
      </section>
    </div>
  );
}
