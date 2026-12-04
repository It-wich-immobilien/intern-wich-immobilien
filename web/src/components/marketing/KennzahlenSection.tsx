// Marketing dashboard, tab "Kennzahlen" – marketing KPIs for admins (WICH-7.5, Caleb 04.12.2026).
// 04.12.2026: moved from its own page /kennzahlen into /marketing?tab=kennzahlen (wish Caleb: one dashboard with
// two tabs, "KI-Team" and "Kennzahlen"). Data now comes from ONE database function kennzahlen_get (0059), which
// checks "admin?" once – before, the row security checked it for every one of ~56,000 rows and the page timed out.
// Shows what the server jobs store every night: Meta ads (kennzahlen_meta.py, 0056) and VibeTrack leads
// (kennzahlen_vibetrack.py, 0057), joined in the views of 0058:
//   kennzahlen_monat (per month), kennzahlen_kampagnen (per Meta campaign), kennzahlen_anzeigen (per ad, with its text).
// Admins only: kennzahlen_get checks "admin?" once; the views and tables are not readable directly (0059).
// Job applications (recruiting) are not shown here (Caleb 04.12.2026: not marketing); the data stays in the database
// (VibeTrack group "recruiting") for a later recruiting view.
// No personal data anywhere: totals per month, campaign and ad.
import Link from "next/link";
import { ArrowDownUp, Bot, GalleryHorizontal, ImageIcon, ImageOff, Info, Video } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { startAntonReview } from "@/lib/ki-team/antonActions";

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
  link_url?: string | null;
  format?: "bild" | "video" | "karussell" | "dynamisch" | null;
  bilder_anzahl?: number | null;
  cta?: string | null;
  bild_pfad?: string | null;
  ausgaben: number;
  klickrate_prozent: number | null;
  verkaeufer_leads: number;
  kaeufer_leads: number;
  kosten_je_verkaeufer_lead: number | null;
  letzter_tag: string;
};


export const KPI_SORTS = ["ausgaben", "verkaeufer", "kosten"] as const;
export type KpiSort = (typeof KPI_SORTS)[number];

type AcqQuelle = { quelle: string | null; leads: number; termine: number; termine_angenommen: number; auftraege: number; verkauft: number; provision: number };
type AcqKampagne = {
  campaign_id: string;
  campaign_name: string | null;
  kontakte: number;
  termine_angenommen: number;
  auftraege: number;
  verkauft: number;
  provision: number;
  ausgaben: number | null;
  kosten_je_auftrag: number | null;
  roi_faktor: number | null;
};
type AcqAbgleich = { kontakte: number; mit_email: number; gefunden_in_vibetrack: number; mit_meta_kampagne: number; vibetrack_mit_email: number; stand: string | null };
type Answer = {
  monat: Monat[];
  kampagnen: Kampagne[];
  anzeigen: Anzeige[];
  acq_quellen?: AcqQuelle[];
  acq_kampagnen?: AcqKampagne[];
  acq_abgleich?: AcqAbgleich;
  stand: { meta: string | null; vibetrack: string | null };
};

// Meta button type (e.g. "LEARN_MORE") → readable label; unknown types as plain words
function ctaLabel(cta: string, labels: Record<string, string>) {
  return labels[cta] ?? cta.toLowerCase().replace(/_/g, " ");
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// Only render for admins (the marketing page checks; the database function checks again).
export async function KennzahlenSection({ sort }: { sort: KpiSort }) {
  const { t, locale } = await getMessages();
  const tk = t.kennzahlen;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_get", { p_sort: sort });
  if (error || !data) {
    // admins see the real reason, so a problem can be fixed instead of guessed
    return <Alert kind="error">{tk.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  }
  const answer = data as Answer;
  const monate = answer.monat ?? [];
  const kampagnen = answer.kampagnen ?? [];
  const anzeigen = answer.anzeigen ?? [];
  const quellen = answer.acq_quellen ?? [];
  const acqKampagnen = answer.acq_kampagnen ?? [];
  const abgleich = answer.acq_abgleich;
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((100 * a) / b)} %` : "–");

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number | null | undefined) =>
    n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const num = (n: number | null | undefined) => (n == null ? "–" : Number(n).toLocaleString(loc));
  const month = (d: string) => new Date(d).toLocaleDateString(loc, { month: "short", year: "numeric", timeZone: "UTC" });
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });

  // tiles: last 3 FULL months compared with the 3 months before. The running month is left out
  // (on 4 December it holds only 3 days and would make the recent figures look worse than they are).
  const sum = (rows: Monat[], k: keyof Monat) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const thisMonth = new Date().toISOString().slice(0, 7); // "2026-12"
  const full = monate.filter((m) => !m.monat.startsWith(thisMonth));
  const jetzt = full.slice(0, 3);
  const vorher = full.slice(3, 6);
  const kpl = (rows: Monat[]) => {
    const l = sum(rows, "verkaeufer_leads_meta");
    return l > 0 ? sum(rows, "ausgaben") / l : null;
  };
  const tiles = [
    { label: tk.tiles.spend, now: eur(sum(jetzt, "ausgaben")), before: eur(sum(vorher, "ausgaben")) },
    { label: tk.tiles.sellerLeads, now: num(sum(jetzt, "verkaeufer_leads")), before: num(sum(vorher, "verkaeufer_leads")) },
    { label: tk.tiles.costPerSeller, now: eur(kpl(jetzt)), before: eur(kpl(vorher)) },
    { label: tk.tiles.buyerLeads, now: num(sum(jetzt, "kaeufer_leads")), before: num(sum(vorher, "kaeufer_leads")) },
  ];

  const th = "px-3 py-2 text-left font-medium";
  const thr = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-2";
  const tdr = "px-3 py-2 text-right tabular-nums";
  const sortLink = (key: KpiSort, label: string) => (
    <Link
      href={`/marketing?tab=kennzahlen&sort=${key}#kampagnen`}
      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-sm ${sort === key ? "bg-brand text-white" : "border border-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <p className="text-sm text-neutral-600">{tk.intro}</p>
        <p className="text-xs text-neutral-500">
          {tk.dataState
            .replace("{meta}", answer.stand?.meta ? day(answer.stand.meta) : "–")
            .replace("{vt}", answer.stand?.vibetrack ? day(answer.stand.vibetrack) : "–")}
        </p>
      </header>

      {/* tiles */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{tk.tiles.heading}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* from lead to sale – Acquiza (0061) */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{tk.acq.heading}</h2>
        <p className="text-sm text-neutral-600">{tk.acq.intro}</p>
        {!abgleich?.stand ? (
          <p className="card p-4 text-sm text-neutral-600">{tk.acq.none}</p>
        ) : (
          <>
            <p className="text-xs text-neutral-500">{tk.acq.stand.replace("{day}", day(abgleich.stand))}</p>
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900">
                  <tr>
                    <th className={th}>{tk.acq.source}</th>
                    <th className={thr}>{tk.acq.leads}</th>
                    <th className={thr}>{tk.acq.appointments}</th>
                    <th className={thr}>{tk.acq.accepted}</th>
                    <th className={thr}>{tk.acq.mandates}</th>
                    <th className={thr}>{tk.acq.leadToMandate}</th>
                    <th className={thr}>{tk.acq.sold}</th>
                    <th className={thr}>{tk.acq.commission}</th>
                  </tr>
                </thead>
                <tbody>
                  {quellen.map((q) => (
                    <tr key={q.quelle ?? "–"} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                      <td className={td}>{q.quelle ?? "–"}</td>
                      <td className={tdr}>{num(q.leads)}</td>
                      <td className={tdr}>{num(q.termine)}</td>
                      <td className={tdr}>{num(q.termine_angenommen)}</td>
                      <td className={tdr}>{num(q.auftraege)}</td>
                      <td className={`${tdr} font-medium`}>{pct(q.auftraege, q.leads)}</td>
                      <td className={tdr}>{num(q.verkauft)}</td>
                      <td className={`${tdr} font-medium`}>{eur(q.provision)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="flex items-start gap-1.5 text-xs text-neutral-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {tk.acq.note}
            </p>

            <h3 className="pt-4 font-semibold">{tk.acq.roiHeading}</h3>
            <p className="text-sm text-neutral-600">
              {tk.acq.match
                .replace("{found}", num(abgleich.mit_meta_kampagne))
                .replace("{total}", num(abgleich.kontakte))
                .replace("{email}", num(abgleich.mit_email))
                .replace("{vt}", num(abgleich.vibetrack_mit_email))}
            </p>
            {acqKampagnen.length === 0 ? (
              <p className="card p-4 text-sm text-neutral-600">{tk.acq.noMatch}</p>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900">
                    <tr>
                      <th className={th}>{tk.campaigns.campaign}</th>
                      <th className={thr}>{tk.cols.spend}</th>
                      <th className={thr}>{tk.acq.matched}</th>
                      <th className={thr}>{tk.acq.mandates}</th>
                      <th className={thr}>{tk.acq.costPerMandate}</th>
                      <th className={thr}>{tk.acq.sold}</th>
                      <th className={thr}>{tk.acq.commission}</th>
                      <th className={thr}>{tk.acq.roi}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {acqKampagnen.map((c) => (
                      <tr key={c.campaign_id} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                        <td className={`${td} max-w-xs`}>{c.campaign_name ?? c.campaign_id}</td>
                        <td className={tdr}>{eur(c.ausgaben)}</td>
                        <td className={tdr}>{num(c.kontakte)}</td>
                        <td className={tdr}>{num(c.auftraege)}</td>
                        <td className={tdr}>{eur(c.kosten_je_auftrag)}</td>
                        <td className={tdr}>{num(c.verkauft)}</td>
                        <td className={tdr}>{eur(c.provision)}</td>
                        <td className={`${tdr} font-semibold`}>{c.roi_faktor == null ? "–" : `${num(c.roi_faktor)} ×`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="flex items-start gap-1.5 text-xs text-neutral-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {tk.acq.roiNote}
            </p>
          </>
        )}
      </section>

      {/* per ad, with its text */}
      <section id="anzeigen" className="scroll-mt-20 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{tk.ads.heading}</h2>
          {/* Anton reviews the ads (task 9) – opens his ticket; also runs automatically every Monday (0064) */}
          <form action={startAntonReview}>
            <button className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
              <Bot className="h-4 w-4" aria-hidden /> {tk.ads.antonStart}
            </button>
          </form>
        </div>
        <p className="text-sm text-neutral-600">{tk.ads.intro}</p>
        <p className="text-xs text-neutral-500">{tk.ads.antonHint}</p>
        <div className="space-y-3">
          {anzeigen.map((a) => (
            <article key={a.ad_id} className="card grid gap-4 p-4 md:grid-cols-[220px_1fr]">
              {/* the ad as people saw it: picture, headline, text, button (picture from our bucket, 0063) */}
              <figure className="space-y-1">
                {a.bild_pfad ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private picture via our own route, no image optimizer
                  <img
                    src={`/marketing/anzeigenbild/${a.bild_pfad}`}
                    alt={a.title || a.ad_name || tk.ads.picture}
                    loading="lazy"
                    className="w-full rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center rounded-lg border border-dashed border-neutral-300 text-neutral-400 dark:border-neutral-700">
                    <ImageOff className="h-6 w-6" aria-label={tk.ads.noPicture} />
                  </div>
                )}
                {a.format && (
                  <figcaption className="flex items-center gap-1 text-xs text-neutral-500">
                    {a.format === "video" ? <Video className="h-3.5 w-3.5" aria-hidden /> : a.format === "bild" ? <ImageIcon className="h-3.5 w-3.5" aria-hidden /> : <GalleryHorizontal className="h-3.5 w-3.5" aria-hidden />}
                    {tk.ads.formats[a.format].replace("{n}", String(a.bilder_anzahl ?? ""))}
                  </figcaption>
                )}
              </figure>
              <div className="min-w-0 space-y-2">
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
                {a.body && <p className="line-clamp-[12] whitespace-pre-wrap text-sm">{a.body}</p>}
                {(a.cta || a.link_url) && (
                  <p className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                    {a.cta && a.cta !== "NO_BUTTON" && (
                      <span className="rounded-md border border-neutral-300 px-2 py-0.5 font-medium text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
                        {ctaLabel(a.cta, tk.ads.cta)}
                      </span>
                    )}
                    {a.link_url && <span className="truncate">{host(a.link_url)}</span>}
                  </p>
                )}
              </div>
            </article>
          ))}
          {anzeigen.length === 0 && <p className="card p-4 text-sm text-neutral-600">{tk.ads.none}</p>}
        </div>
      </section>
    </div>
  );
}
