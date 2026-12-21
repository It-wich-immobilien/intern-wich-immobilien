// "Nach Kategorie" – every Meta campaign in one of Niclas's six categories, each judged by its own measure
// (WICH-7.5, Niclas 07.12.2026: e-mail + funnel sketch, migration 0069). Admins only (inside the KPIs tab).
//   Stufe 1 Vertrauen/Bekanntheit → impressions, CPM · Stufe 2 Haus-Werbung → traffic, CPM max 20 € ·
//   Stufe 3 Suchauftrag (+ Investor/MFH), Erstgespräch → leads · Retargeting → traffic, CPM ·
//   Arbeitgeber & Wachstum (key "personal") → like stage 1: impressions, CPM; applications as extra (0093, Niclas 13.12.2026)
// Categories are suggested from the campaign name; an admin confirms or changes them here.
import { singularOne } from "@/lib/i18n-count";
import { Check, Info, Sparkles, TriangleAlert } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { acceptSuggestions, setKategorie } from "@/lib/marketing/kategorieActions";

export const KATEGORIEN = ["vertrauen", "haus", "suchauftrag", "erstgespraech", "retargeting", "personal"] as const;
type Kat = (typeof KATEGORIEN)[number];
const CPM_MAX_HAUS = 20; // Niclas 07.12.2026: stage 2 "Anlässe" – CPM at most 20 €

type Zahlen = { ausgaben: number; impressionen: number; link_klicks: number; meta_leads: number; verkaeufer_leads: number; bewerbungen: number };
type Summe = Zahlen & { kampagnen: number; vorschlaege: number };
type Kampagne = Zahlen & { campaign_id: string; name: string; kategorie: Kat | null; bestaetigt: boolean; letzter_tag: string };
type Antwort = { von: string; kategorien: Partial<Record<Kat | "ohne", Summe>>; kampagnen: Kampagne[] };

const STUFE: Record<Kat, string> = { vertrauen: "1", haus: "2", suchauftrag: "3", erstgespraech: "3", retargeting: "3", personal: "1" };

export async function KategorienSection({ offen: aufgeklappt = false }: { offen?: boolean } = {}) {
  const { t, locale } = await getMessages();
  const tc = t.kennzahlen.kategorien;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_kategorien", { p_tage: 90 });
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const a = data as Antwort;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number) => (Number.isFinite(n) ? Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: n < 100 ? 2 : 0 }) : "–");
  const num = (n: number) => Math.round(Number(n)).toLocaleString(loc);
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });
  const per = (x: number, y: number) => (y > 0 ? x / y : NaN);

  // the measure of a category: main figure, its cost, and whether a limit is broken
  const measure = (k: Kat, z: Zahlen): { main: string; cost: string; bad: boolean } => {
    const cpm = per(z.ausgaben * 1000, z.impressionen);
    if (k === "vertrauen") return { main: tc.units.impressions.replace("{n}", num(z.impressionen)), cost: tc.units.cpm.replace("{eur}", eur(cpm)), bad: false };
    if (k === "haus")
      return {
        main: tc.units.clicks.replace("{n}", num(z.link_klicks)),
        cost: `${tc.units.cpm.replace("{eur}", eur(cpm))} · ${tc.units.cpc.replace("{eur}", eur(per(z.ausgaben, z.link_klicks)))}`,
        bad: Number.isFinite(cpm) && cpm > CPM_MAX_HAUS,
      };
    if (k === "retargeting")
      return { main: tc.units.clicks.replace("{n}", num(z.link_klicks)), cost: `${tc.units.cpc.replace("{eur}", eur(per(z.ausgaben, z.link_klicks)))} · ${tc.units.cpm.replace("{eur}", eur(cpm))}`, bad: false };
    if (k === "personal")
      return {
        main: tc.units.impressions.replace("{n}", num(z.impressionen)),
        cost: `${tc.units.cpm.replace("{eur}", eur(cpm))} · ${tc.units.conversions.replace("{n}", num(z.bewerbungen || z.meta_leads))}`,
        bad: false,
      };
    // suchauftrag, erstgespraech: seller leads from VibeTrack (the real lead), Meta's count as a fallback hint
    const leads = z.verkaeufer_leads;
    return {
      main: singularOne(tc.units.leads.replace("{n}", num(leads))) + (leads === 0 && z.meta_leads > 0 ? ` (${tc.units.metaLeads.replace("{n}", num(z.meta_leads))})` : ""),
      cost: tc.units.perLead.replace("{eur}", eur(per(z.ausgaben, leads))),
      bad: false,
    };
  };

  const ohne = a.kategorien.ohne;
  const vorschlaege = a.kampagnen.filter((c) => c.kategorie && !c.bestaetigt).length;
  const th = "px-3 py-2 text-left font-medium";
  const thr = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-2";
  const tdr = "px-3 py-2 text-right tabular-nums";

  return (
    <section id="kategorien" className="scroll-mt-20 space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{tc.heading}</h2>
        <p className="text-sm text-neutral-600">{tc.intro.replace("{von}", day(a.von))}</p>
      </div>

      {/* one card per category, in funnel order */}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {KATEGORIEN.map((k) => {
          const s = a.kategorien[k];
          const m = s ? measure(k, s) : null;
          return (
            <li key={k} className={`card space-y-1 p-4 ${m?.bad ? "border-red-400 dark:border-red-700" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{tc.names[k]}</p>
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600 dark:bg-neutral-800">
                  {tc.stage.replace("{n}", STUFE[k])}
                </span>
              </div>
              <p className="text-xs text-neutral-500">{tc.goals[k]}</p>
              {s && m ? (
                <>
                  <p className="pt-1 text-2xl font-bold tabular-nums">{m.main}</p>
                  <p className={`text-sm ${m.bad ? "font-medium text-red-700 dark:text-red-400" : "text-neutral-700 dark:text-neutral-300"}`}>
                    {m.bad && <TriangleAlert className="mr-1 inline h-4 w-4" aria-hidden />}
                    {m.cost}
                  </p>
                  {m.bad && <p className="text-xs text-red-700 dark:text-red-400">{tc.cpmOver.replace("{max}", eur(CPM_MAX_HAUS))}</p>}
                  <p className="text-xs text-neutral-500">
                    {singularOne(tc.spendLine.replace("{eur}", eur(s.ausgaben)).replace("{n}", num(s.kampagnen)))}
                    {s.vorschlaege > 0 ? ` · ${tc.suggestedCount.replace("{n}", num(s.vorschlaege))}` : ""}
                  </p>
                </>
              ) : (
                <p className="pt-1 text-sm text-neutral-500">{tc.none}</p>
              )}
            </li>
          );
        })}
      </ul>

      {ohne && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {singularOne(tc.withoutCategory.replace("{n}", num(ohne.kampagnen)).replace("{eur}", eur(ohne.ausgaben)))}
        </p>
      )}

      {/* assignment per campaign */}
      {/* closed unless opened by hand or reached through "zuordnen=kat"; open work only as a note in the heading (Caleb 21.12.) */}
      <details className="card group p-0" open={aufgeklappt}>
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-4 font-semibold">
          {tc.assignHeading}
          <span className={`inline-flex items-center gap-1 text-sm font-normal ${vorschlaege > 0 ? "text-amber-800 dark:text-amber-300" : "text-neutral-500"}`}>
            {vorschlaege > 0 && <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />}
            – {vorschlaege > 0 ? tc.assignOpen.replace("{n}", num(vorschlaege)) : tc.assignDone}
          </span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
          {vorschlaege > 0 && (
            <form action={acceptSuggestions}>
              <button className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
                <Check className="h-4 w-4" aria-hidden /> {tc.acceptAll.replace("{n}", num(vorschlaege))}
              </button>
            </form>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-neutral-200 text-neutral-600 dark:border-neutral-800">
                <tr>
                  <th className={th}>{t.kennzahlen.campaigns.campaign}</th>
                  <th className={th}>{tc.category}</th>
                  <th className={thr}>{t.kennzahlen.cols.spend}</th>
                  <th className={thr}>{tc.measure}</th>
                  <th className={thr}>{tc.cost}</th>
                </tr>
              </thead>
              <tbody>
                {a.kampagnen.map((c) => {
                  const m = c.kategorie ? measure(c.kategorie, c) : null;
                  return (
                    <tr key={c.campaign_id} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                      <td className={`${td} max-w-xs`}>
                        {c.name}
                        <span className="block text-xs text-neutral-500">{tc.lastDay.replace("{day}", day(c.letzter_tag))}</span>
                      </td>
                      <td className={td}>
                        <form action={setKategorie} className="flex flex-wrap items-center gap-1">
                          <input type="hidden" name="campaign" value={c.campaign_id} />
                          <select
                            name="kategorie"
                            defaultValue={c.kategorie ?? ""}
                            aria-label={tc.category}
                            className="rounded-md border border-neutral-300 px-2 py-1 text-sm dark:border-neutral-700 dark:bg-neutral-950"
                          >
                            <option value="">{tc.choose}</option>
                            {KATEGORIEN.map((k) => (
                              <option key={k} value={k}>{tc.names[k]}</option>
                            ))}
                          </select>
                          <button className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900">
                            {tc.save}
                          </button>
                          {c.kategorie && !c.bestaetigt && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800 dark:bg-sky-950/40 dark:text-sky-300" title={tc.suggestedHint}>
                              <Sparkles className="h-3 w-3" aria-hidden /> {tc.suggested}
                            </span>
                          )}
                        </form>
                      </td>
                      <td className={tdr}>{eur(c.ausgaben)}</td>
                      <td className={tdr}>{m ? m.main : "–"}</td>
                      <td className={`${tdr} ${m?.bad ? "font-medium text-red-700 dark:text-red-400" : ""}`}>{m ? m.cost : "–"}</td>
                    </tr>
                  );
                })}
                {a.kampagnen.length === 0 && (
                  <tr><td className={td} colSpan={5}>{tc.empty}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </details>
      <p className="flex items-start gap-1.5 text-xs text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {tc.note}
      </p>
    </section>
  );
}
