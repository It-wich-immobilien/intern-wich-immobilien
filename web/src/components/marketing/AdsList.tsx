// WICH-23: every Meta ad in one searchable list (Marketing › Ads, admins only).
// Search (name, text, campaign, ad ID), state (running · paused · completed · archived · issue), category and order.
// "Best" uses the measure of the chosen category (0069) – cost per seller lead by default – and only ranks ads that
// reached the minimum (0089: 3 seller leads / 3 applications / 100 clicks / 10,000 impressions).
// Figures cover each ad's whole run time. Read only: nothing is changed in Meta.
import Link from "next/link";
import { GalleryHorizontal, ImageIcon, ImageOff, Info, Search, Trophy, Video } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { KartenAnsehen } from "@/components/marketing/KartenAnsehen";
import { VideoAbspielen } from "@/components/marketing/VideoAbspielen";

export const AD_STATES = ["all", "running", "paused", "completed", "archived", "issue"] as const;
// "marketing" (default) = every category but "personal" (recruiting & employer brand, 0091); "personal" and "all"
// are reached through the small links below the status chips
export const AD_CATEGORIES = ["marketing", "seller", "suchauftrag", "erstgespraech", "retargeting", "haus", "vertrauen", "none", "personal", "all"] as const;
const MARKETING_CATEGORIES: AdCategory[] = AD_CATEGORIES.filter((c) => c !== "personal" && c !== "all");
export const AD_ORDERS = ["best", "leads", "spend", "newest"] as const;
export type AdState = (typeof AD_STATES)[number];
export type AdCategory = (typeof AD_CATEGORIES)[number];
export type AdOrder = (typeof AD_ORDERS)[number];
export type AdsListParams = { search: string; state: AdState; category: AdCategory; order: AdOrder; page: number };

type Measure = "seller" | "applications" | "clicks" | "cpm";
type AdRow = {
  ad_id: string;
  ad_name: string | null;
  adset_name: string | null;
  campaign_name: string | null;
  category: string | null;
  category_confirmed: boolean;
  state: Exclude<AdState, "all">;
  effective_status: string | null;
  end_time: string | null;
  created_time: string | null;
  title: string | null;
  body: string | null;
  format: "bild" | "video" | "karussell" | "dynamisch" | null;
  image_count: number | null;
  picture_path: string | null;
  first_day: string | null;
  last_day: string | null;
  spend: number;
  impressions: number;
  link_clicks: number;
  seller_leads: number;
  applications: number;
  cost_per_seller_lead: number | null;
  cost_per_application: number | null;
  cost_per_click: number | null;
  cpm: number | null;
  ctr_percent: number | null;
  qualified: boolean;
  best_rank: number | null;
};
type Answer = {
  measure: Measure;
  page: number;
  page_size: number;
  total: number;
  counts: Record<AdState, number>;
  status_known: boolean;
  non_marketing: number;
  rows: AdRow[];
};

// one place for the list's address, so every link keeps the other filters
export function adsHref(p: AdsListParams, change: Partial<AdsListParams> = {}) {
  const x = { ...p, page: 1, ...change };
  const q = new URLSearchParams({ tab: "ads" });
  if (x.search) q.set("search", x.search);
  if (x.state !== "all") q.set("state", x.state);
  if (x.category !== "marketing") q.set("category", x.category);
  if (x.order !== "best") q.set("order", x.order);
  if (x.page > 1) q.set("page", String(x.page));
  return `/marketing?${q.toString()}`;
}

const STATE_BADGE: Record<Exclude<AdState, "all">, string> = {
  running: "bg-green-50 text-green-700 border-green-200",
  paused: "bg-amber-50 text-amber-900 border-amber-300",
  completed: "bg-neutral-100 text-neutral-700 border-neutral-300",
  archived: "bg-neutral-100 text-neutral-500 border-neutral-200",
  issue: "bg-red-50 text-red-800 border-red-200",
};

export async function AdsList({ params }: { params: AdsListParams }) {
  const { t, locale } = await getMessages();
  const ta = t.marketing_ads;
  const tk = t.kennzahlen;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("meta_ads_search", {
    p_search: params.search || null,
    p_state: params.state,
    p_category: params.category,
    p_order: params.order,
    p_page: params.page,
  });
  if (error || !data) return <Alert kind="error">{ta.loadError}</Alert>;
  const answer = data as Answer;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number | null | undefined, digits = 0) =>
    n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: digits });
  const num = (n: number | null | undefined) => (n == null ? "–" : Number(n).toLocaleString(loc));
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });
  const categoryName = (k: string | null) =>
    k ? (tk.kategorien.names as Record<string, string>)[k] ?? k : tk.ads.views.ohne;

  // the figures of one ad: always spend, then the measure of the chosen category first
  const figures = (a: AdRow): [string, string][] => {
    const spend: [string, string] = [ta.cols.spend, eur(a.spend)];
    if (answer.measure === "applications")
      return [spend, [ta.cols.applications, num(a.applications)], [ta.cols.costPerApplication, eur(a.cost_per_application)], [ta.cols.ctr, a.ctr_percent == null ? "–" : `${num(a.ctr_percent)} %`]];
    if (answer.measure === "clicks")
      return [spend, [ta.cols.clicks, num(a.link_clicks)], [ta.cols.cpc, eur(a.cost_per_click, 2)], [ta.cols.cpm, eur(a.cpm, 2)]];
    if (answer.measure === "cpm")
      return [spend, [ta.cols.impressions, num(a.impressions)], [ta.cols.cpm, eur(a.cpm, 2)], [ta.cols.ctr, a.ctr_percent == null ? "–" : `${num(a.ctr_percent)} %`]];
    return [spend, [ta.cols.sellerLeads, num(a.seller_leads)], [ta.cols.costPerSellerLead, eur(a.cost_per_seller_lead)], [ta.cols.ctr, a.ctr_percent == null ? "–" : `${num(a.ctr_percent)} %`]];
  };

  const pages = Math.max(1, Math.ceil(answer.total / answer.page_size));
  const chip = (active: boolean) =>
    `rounded-md border px-3 py-1 text-sm ${active ? "border-brand bg-brand/10 font-medium text-brand" : "border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700"}`;

  return (
    <div className="space-y-5">
      <p className="text-sm text-neutral-600">{ta.intro}</p>

      {/* quick views: what Caleb asked for */}
      <div className="flex flex-wrap gap-2">
        <Link href={adsHref(params, { state: "running", order: "best" })} className={chip(params.state === "running" && params.order === "best")}>
          <Trophy className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> {ta.presets.bestRunning}
        </Link>
        <Link href={adsHref(params, { state: "all", order: "best" })} className={chip(params.state === "all" && params.order === "best")}>
          <Trophy className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> {ta.presets.bestAll}
        </Link>
      </div>

      {/* search, category and order (GET form – the address can be bookmarked or shared) */}
      <form method="get" action="/marketing" className="card flex flex-wrap items-end gap-3 p-3">
        <input type="hidden" name="tab" value="ads" />
        {params.state !== "all" && <input type="hidden" name="state" value={params.state} />}
        <label className="min-w-56 flex-1 space-y-1 text-xs text-neutral-600">
          {ta.searchLabel}
          <input name="search" defaultValue={params.search} placeholder={ta.searchPlaceholder} className="field w-full" />
        </label>
        <label className="space-y-1 text-xs text-neutral-600">
          {ta.categoryLabel}
          <select name="category" defaultValue={params.category} className="field block">
            {MARKETING_CATEGORIES.map((c) => (
              <option key={c} value={c}>{ta.categories[c]}</option>
            ))}
            {/* not marketing: in the same dropdown, below its own heading (Caleb 10.12.2026: the small link was too easy to miss) */}
            <optgroup label={ta.notMarketingGroup}>
              <option value="personal">{ta.categories.personal}</option>
              <option value="all">{ta.categories.all}</option>
            </optgroup>
          </select>
        </label>
        <label className="space-y-1 text-xs text-neutral-600">
          {ta.orderLabel}
          <select name="order" defaultValue={params.order} className="field block">
            {AD_ORDERS.map((o) => (
              <option key={o} value={o}>{ta.orders[o]}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          <Search className="h-4 w-4" aria-hidden /> {ta.searchButton}
        </button>
      </form>

      {/* state with counts (counts follow search and category) */}
      <nav className="flex flex-wrap gap-2" aria-label={ta.stateLabel}>
        {AD_STATES.map((s) => (
          <Link key={s} href={adsHref(params, { state: s })} aria-current={params.state === s ? "true" : undefined} className={chip(params.state === s)}>
            {ta.states[s]} <span className="tabular-nums text-neutral-500">{num(answer.counts[s])}</span>
          </Link>
        ))}
      </nav>

      {/* the small space for everything that is not marketing (Caleb 10.12.2026) */}
      <p className="text-sm">
        {params.category === "personal" || params.category === "all" ? (
          <Link href={adsHref(params, { category: "marketing" })} className="text-brand hover:underline">{ta.onlyMarketing}</Link>
        ) : (
          <>
            <Link href={adsHref(params, { category: "personal" })} className="text-brand hover:underline">
              {ta.nonMarketingLink.replace("{n}", num(answer.non_marketing))}
            </Link>
            {" · "}
            <Link href={adsHref(params, { category: "all" })} className="text-brand hover:underline">{ta.allLink}</Link>
          </>
        )}
      </p>

      <div className="space-y-1 text-xs text-neutral-500">
        <p className="flex items-start gap-1.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {ta.measures[answer.measure]}
        </p>
        {!answer.status_known && <p className="pl-5">{ta.statusPending}</p>}
      </div>

      <p className="text-sm font-medium">{ta.result.replace("{n}", num(answer.total))}</p>

      <div className="space-y-2">
        {answer.rows.map((a) => (
          <article key={a.ad_id} className="card grid gap-3 p-3 sm:grid-cols-[88px_1fr] lg:grid-cols-[88px_1fr_auto]">
            {/* picture */}
            <div className="relative">
              {a.picture_path ? (
                // eslint-disable-next-line @next/next/no-img-element -- private picture via our own route, no image optimizer
                <img
                  src={`/marketing/anzeigenbild/${a.picture_path}`}
                  alt={a.title || a.ad_name || tk.ads.picture}
                  loading="lazy"
                  className="aspect-square w-full rounded-md border border-neutral-200 object-cover dark:border-neutral-800"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded-md border border-dashed border-neutral-300 text-neutral-400 dark:border-neutral-700">
                  <ImageOff className="h-5 w-5" aria-label={tk.ads.noPicture} />
                </div>
              )}
              {params.order === "best" && a.best_rank != null && (
                <span className="absolute -left-1.5 -top-1.5 rounded-full bg-brand px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                  {ta.rank.replace("{n}", String(a.best_rank))}
                </span>
              )}
            </div>

            {/* name, campaign, state, run time, text */}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded border px-1.5 py-0.5 text-xs font-medium ${STATE_BADGE[a.state]}`}>{ta.states[a.state]}</span>
                <h3 className="min-w-0 truncate font-semibold" title={a.ad_name ?? a.ad_id}>{a.ad_name || a.ad_id}</h3>
              </div>
              <p className="truncate text-xs text-neutral-600" title={a.campaign_name ?? ""}>
                {a.campaign_name ?? "–"} · {categoryName(a.category)}
                {a.category && !a.category_confirmed && <span className="text-neutral-400"> {ta.suggested}</span>}
              </p>
              <p className="text-xs text-neutral-500">
                {a.first_day && a.last_day ? ta.ran.replace("{from}", day(a.first_day)).replace("{to}", day(a.last_day)) : ta.noSpend}
                {a.end_time && (
                  <> · {(a.state === "completed" ? ta.ended : ta.ends).replace("{date}", day(a.end_time))}</>
                )}
                {params.order === "best" && !a.qualified && a.spend > 0 && <> · {ta.belowMin}</>}
              </p>
              <details className="text-sm">
                <summary className="cursor-pointer text-xs text-brand hover:underline">
                  {a.format === "video" ? <Video className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : a.format === "karussell" ? <GalleryHorizontal className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : <ImageIcon className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />}
                  {ta.showText}
                </summary>
                <div className="mt-2 space-y-2">
                  {a.title && <p className="font-medium">{a.title}</p>}
                  {a.body && <p className="whitespace-pre-wrap text-sm text-neutral-700">{a.body}</p>}
                  {!a.title && !a.body && <p className="text-xs text-neutral-500">{ta.noText}</p>}
                  <div className="flex flex-wrap gap-3">
                    {a.format === "video" && (
                      <VideoAbspielen adId={a.ad_id} label={tk.ads.video.play} close={tk.ads.video.close} note={tk.ads.video.note} noteFallback={tk.ads.video.noteFallback} />
                    )}
                    {a.format === "karussell" && (a.image_count ?? 0) > 1 && (
                      <KartenAnsehen adId={a.ad_id} label={tk.ads.cards.show.replace("{n}", String(a.image_count))} close={tk.ads.cards.close} card={tk.ads.cards.card} empty={tk.ads.cards.empty} />
                    )}
                  </div>
                  <p className="text-xs text-neutral-400">{ta.adId.replace("{id}", a.ad_id)}</p>
                </div>
              </details>
            </div>

            {/* figures over the whole run time */}
            <dl className="grid grid-cols-4 gap-x-4 gap-y-1 text-right sm:col-span-2 lg:col-span-1 lg:grid-cols-2">
              {figures(a).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-neutral-500">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
        {answer.rows.length === 0 && <p className="card p-4 text-sm text-neutral-600">{ta.none}</p>}
      </div>

      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label={ta.pages}>
          {params.page > 1 ? <Link href={adsHref(params, { page: params.page - 1 })} className="btn btn-secondary">{ta.prev}</Link> : <span />}
          <span className="text-neutral-500">{ta.page.replace("{n}", String(params.page)).replace("{m}", String(pages))}</span>
          {params.page < pages ? <Link href={adsHref(params, { page: params.page + 1 })} className="btn btn-secondary">{ta.next}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
