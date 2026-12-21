// "Was die Werbung je Landkreis bringt" after Niclas's Fassung 6 ("Zahlen › Landkreise"), WICH-7.8, migration 0078.
// Meta spend and seller leads per district (campaigns assigned to districts), mandates, sales and commission from
// onOffice (postcode → district, official list from the Akquise app), and commission per advertising euro.
// An approximation: commission from every source, spend only Meta – exact per lead with WICH-18. Admins only.
import { singularOne } from "@/lib/i18n-count";
import Link from "next/link";
import { Check, Info, MapPin, Sparkles, TriangleAlert } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { acceptKreisSuggestions, setKreise } from "@/lib/marketing/kreisActions";

export const LK_ZEITRAEUME = ["jahr", "12m"] as const;
export type LkZeitraum = (typeof LK_ZEITRAEUME)[number];
// 0090 (Caleb 10.12.2026): 8 main districts, the rest under "Weitere Landkreise", campaigns for all under "Alle Landkreise"
const ALL_DISTRICTS = "Alle Landkreise (übergreifend)";
const OTHER_DISTRICTS = "Weitere Landkreise";
const KREISE = ["Kronach", "Kulmbach", "Bayreuth", "Sonneberg", "Coburg", "Lichtenfels", "Bamberg", "Hof", OTHER_DISTRICTS, ALL_DISTRICTS];

type Kreis = { landkreis: string; ausgaben: number; leads: number; auftraege: number; verkauft: number; provision: number };
type Kampagne = { campaign_id: string; name: string; kreise: string[] | null; bestaetigt: boolean; ausgaben: number; leads: number };
type Antwort = {
  von: string;
  bis: string;
  kreise: Kreis[];
  unbekannt: { auftraege: number; verkauft: number } | null;
  ohne_kreis: { kampagnen: number; ausgaben: number } | null;
  kampagnen: Kampagne[];
  plz_fehlt: number;
  stand: string | null;
};

export async function LandkreiseSection({ zeitraum, offen: aufgeklappt = false }: { zeitraum: LkZeitraum; offen?: boolean }) {
  const { t, locale } = await getMessages();
  const tl = t.kennzahlen.landkreise;
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const von = zeitraum === "jahr" ? `${today.getFullYear()}-01-01` : iso(new Date(today.getFullYear() - 1, today.getMonth(), today.getDate() + 1));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_landkreise", { p_von: von, p_bis: iso(today) });
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const a = data as Antwort;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const eur2 = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 2 }));
  const num = (n: number | null, d = 0) => (n == null ? "–" : Number(n).toLocaleString(loc, { maximumFractionDigits: d }));
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });
  const kreisName = (k: string) => (k === ALL_DISTRICTS ? tl.allDistricts : k === OTHER_DISTRICTS ? tl.otherDistricts : k);

  const rows = a.kreise.map((k) => ({ ...k, jeEuro: k.ausgaben > 0 ? k.provision / k.ausgaben : null, jeLead: k.leads > 0 ? k.ausgaben / k.leads : null }));
  const maxProv = Math.max(1, ...rows.map((r) => r.provision));
  const ohneErtrag = rows.filter((r) => r.ausgaben >= 200 && r.provision === 0 && r.landkreis !== ALL_DISTRICTS);
  const offen = a.kampagnen.filter((c) => !c.bestaetigt && c.kreise).length;
  const th = "px-3 py-2 text-right font-medium";

  return (
    <section id="landkreise" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><MapPin className="h-5 w-5 text-brand" aria-hidden /> {tl.heading}</h2>
          <p className="text-sm text-neutral-600">{tl.intro.replace("{von}", day(a.von)).replace("{bis}", day(a.bis))}</p>
        </div>
        <nav className="flex gap-2" aria-label={tl.period}>
          {LK_ZEITRAEUME.map((z) => (
            <Link
              key={z}
              href={`/marketing?tab=kennzahlen&lk=${z}#landkreise`}
              aria-current={zeitraum === z ? "true" : undefined}
              className={`rounded-md border px-3 py-1 text-sm ${zeitraum === z ? "border-brand bg-brand/10 font-medium text-brand" : "border-neutral-300 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"}`}
            >
              {tl.periods[z]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-neutral-200 text-neutral-600 dark:border-neutral-800">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{tl.cols.district}</th>
              <th className={th}>{tl.cols.spend}</th>
              <th className={th}>{tl.cols.leads}</th>
              <th className={th}>{tl.cols.perLead}</th>
              <th className={th}>{tl.cols.mandates}</th>
              <th className={th}>{tl.cols.sold}</th>
              <th className="px-3 py-2 text-left font-medium">{tl.cols.commission}</th>
              <th className={th}>{tl.cols.perEuro}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const tone = r.jeEuro == null ? "" : r.jeEuro >= 1 ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400";
              return (
                <tr key={r.landkreis} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                  <td className="px-3 py-2 font-medium">{kreisName(r.landkreis)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.ausgaben ? eur(r.ausgaben) : "–"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.leads ? num(r.leads, 1) : "–"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{eur(r.jeLead)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{num(r.auftraege)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{num(r.verkauft)}</td>
                  <td className="min-w-40 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                        <div className="h-full bg-brand" style={{ width: `${(100 * r.provision) / maxProv}%` }} />
                      </div>
                      <span className="w-24 text-right tabular-nums">{r.provision ? eur(r.provision) : "–"}</span>
                    </div>
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${tone}`}>{eur2(r.jeEuro)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 text-sm">
        {/* M1 (Niclas, 14.12.2026): no "Das heißt" sentence while the commission still counts every source –
            comes back once only mandates from advertising count (WICH-14). */}
        {ohneErtrag.length > 0 && (
          <p className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {tl.noReturn.replace("{list}", ohneErtrag.map((r) => `${kreisName(r.landkreis)} (${eur(r.ausgaben)})`).join(", "))}
          </p>
        )}
      </div>

      {/* campaign → districts */}
      {/* closed unless opened by hand or reached through "zuordnen=lk" (after saving, from a task or a notification);
          something to do only shows as a note in the heading (Caleb 21.12.) */}
      <details className="card p-0" open={aufgeklappt}>
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-4 font-semibold">
          {tl.assignHeading}
          <span className={`inline-flex items-center gap-1 text-sm font-normal ${(a.ohne_kreis?.kampagnen ?? 0) > 0 || offen > 0 ? "text-amber-800 dark:text-amber-300" : "text-neutral-500"}`}>
            {((a.ohne_kreis?.kampagnen ?? 0) > 0 || offen > 0) && <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />}
            – {(a.ohne_kreis?.kampagnen ?? 0) > 0
              ? singularOne(tl.withoutDistrict.replace("{n}", num(a.ohne_kreis!.kampagnen)).replace("{eur}", eur(a.ohne_kreis!.ausgaben)))
              : offen > 0 ? tl.openSuggestions.replace("{n}", num(offen)) : tl.allAssigned}
          </span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
          {offen > 0 && (
            <form action={acceptKreisSuggestions}>
              <button className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
                <Check className="h-4 w-4" aria-hidden /> {tl.acceptAll.replace("{n}", num(offen))}
              </button>
            </form>
          )}
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {a.kampagnen.map((c) => (
              <li key={c.campaign_id} className="py-2">
                <form action={setKreise} className="space-y-1">
                  <input type="hidden" name="campaign" value={c.campaign_id} />
                  <input type="hidden" name="lk" value={zeitraum} />
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{c.name}</span>
                    <span className="text-xs text-neutral-500">{eur(c.ausgaben)} · {singularOne(tl.leadsShort.replace("{n}", num(c.leads)))}</span>
                    {c.kreise && !c.bestaetigt && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800 dark:bg-sky-950/40 dark:text-sky-300">
                        <Sparkles className="h-3 w-3" aria-hidden /> {tl.suggested}
                      </span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {KREISE.map((k) => (
                      <label key={k} className="inline-flex items-center gap-1 text-xs">
                        <input type="checkbox" name="kreis" value={k} defaultChecked={c.kreise?.includes(k) ?? false} />
                        {kreisName(k)}
                      </label>
                    ))}
                    <button className="rounded-md border border-neutral-300 px-2 py-0.5 text-xs hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900">{tl.save}</button>
                  </div>
                </form>
              </li>
            ))}
            {a.kampagnen.length === 0 && <li className="py-2 text-sm text-neutral-600">{tl.noCampaigns}</li>}
          </ul>
        </div>
      </details>

      <p className="flex items-start gap-1.5 text-xs text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {tl.note}
          {a.unbekannt && (a.unbekannt.auftraege > 0 || a.unbekannt.verkauft > 0)
            ? ` ${tl.unknown.replace("{a}", num(a.unbekannt.auftraege)).replace("{v}", num(a.unbekannt.verkauft))}` : ""}
          {a.plz_fehlt > 0 ? ` ${tl.plzMissing}` : ""}
        </span>
      </p>
    </section>
  );
}
