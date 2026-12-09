// KPI overview after Niclas's prototype (Fassung 6, "Zahlen › Überblick"), WICH-7.5, migrations 0071/0081:
// six targets with a traffic light, and seller leads per week. Admins only (inside the KPIs tab).
// Niclas 09.12.2026: the six values are fixed minimums (10 · 43 % · 50 % · 21 % · at most 375 € · ROAS 6); the target is
// the average of the last three completed months, never worse than the minimum (lib/marketing/ziele.ts). Actual value =
// last completed month. Light: green from the target, yellow between minimum and target, red below the minimum;
// costs: green up to the target, yellow up to 500 €, red above. ROAS grey until the Akquise data (WICH-18).
import { Pencil, Info } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { HoverZonen } from "@/components/ui/HoverZonen";
import { setZiele } from "@/lib/marketing/zielActions";
import { AMPEL_BADGE, AMPEL_BAR, ampelZiel } from "@/lib/marketing/ampel";
import { monatsWert, zielInfo, type MonatsWerte } from "@/lib/marketing/ziele";

export type ZielKey = "auftraege_monat" | "lead_termin" | "termin_auftrag" | "lead_auftrag" | "kosten_lead" | "roas";
export type UeberblickAntwort = {
  ziele: Record<ZielKey | "kosten_auftrag", { wert: number; minimum: number | null; gelb_bis: number | null; geaendert_am: string }>;
  monat: string;
  monate: MonatsWerte[]; // last three completed months, oldest first (0083)
  jahr: string;
  ist: {
    auftraege_monat: number;
    auftraege_laufend: number;
    leads: number;
    termine: number;
    auftraege: number;
    meta_ausgaben_jahr: number;
    meta_verkaeufer_leads_jahr: number;
    meta_auftraege_jahr: number;
    meta_leads_akquise_jahr: number;
  };
  wochen: { woche: string; leads: number }[];
  stand: { akquise: string | null; onoffice: string | null; vibetrack: string | null; meta: string | null };
};
// ISO week number of a date (Monday-based), for the chart axis
export function kw(d: string) {
  const t = new Date(d);
  const x = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 4 - (t.getUTCDay() || 7)));
  return Math.ceil(((x.getTime() - Date.UTC(x.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
}

export async function ZieleUeberblick() {
  const { t, locale } = await getMessages();
  const tz = t.kennzahlen.ziele;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_ueberblick");
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const a = data as UeberblickAntwort;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const pct = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : `${n.toLocaleString(loc, { maximumFractionDigits: 1 })} %`);
  const num = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { maximumFractionDigits: 1 }));
  const day = (d: string | null) => (d ? new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" }) : "–");
  const monthName = new Date(a.monat).toLocaleDateString(loc, { month: "long", year: "numeric", timeZone: "UTC" });
  const div = (x: number, y: number, f = 1) => (y > 0 ? (x * f) / y : null);
  const i = a.ist;

  // the six cards: actual value = last completed month; "year so far" as context; where the number comes from
  const letzter = a.monate?.[a.monate.length - 1];
  const yr = {
    lead_termin: div(i.termine, i.leads, 100),
    termin_auftrag: div(i.auftraege, i.termine, 100),
    lead_auftrag: div(i.auftraege, i.leads, 100),
    kosten_lead: div(i.meta_ausgaben_jahr, i.meta_verkaeufer_leads_jahr),
  };
  const rows: { k: ZielKey; ist: number | null; hoch: boolean; f: (n: number | null) => string; basis: string }[] = [
    { k: "auftraege_monat", ist: monatsWert("auftraege_monat", letzter), hoch: true, f: num, basis: tz.basis.month.replace("{month}", monthName).replace("{n}", String(i.auftraege_laufend)) },
    { k: "lead_termin", ist: monatsWert("lead_termin", letzter), hoch: true, f: pct, basis: tz.basis.akquiseMonth.replace("{month}", monthName).replace("{y}", pct(yr.lead_termin)) },
    { k: "termin_auftrag", ist: monatsWert("termin_auftrag", letzter), hoch: true, f: pct, basis: tz.basis.akquiseMonth.replace("{month}", monthName).replace("{y}", pct(yr.termin_auftrag)) },
    { k: "lead_auftrag", ist: monatsWert("lead_auftrag", letzter), hoch: true, f: pct, basis: tz.basis.akquiseMonth.replace("{month}", monthName).replace("{y}", pct(yr.lead_auftrag)) },
    { k: "kosten_lead", ist: monatsWert("kosten_lead", letzter), hoch: false, f: eur, basis: tz.basis.metaMonth.replace("{month}", monthName).replace("{y}", eur(yr.kosten_lead)) },
    // ROAS needs commission rate, origin and withdrawals from the Akquise data (WICH-18): grey until then, no estimate
    { k: "roas", ist: null, hoch: true, f: num, basis: tz.basis.roasLater },
  ];
  // months the average is taken from, e.g. "Sep–Nov"
  const mon = (d?: string) => (d ? new Date(d).toLocaleDateString(loc, { month: "short", timeZone: "UTC" }) : "");
  const spanne = a.monate?.length ? `${mon(a.monate[0]?.monat)}–${mon(letzter?.monat)}` : "";

  // leads per week: the running week is drawn, but left out of the averages (it is not over yet)
  const w = a.wochen.map((x) => Number(x.leads));
  const full = w.slice(0, -1);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const last4 = avg(full.slice(-4));
  const prev4 = avg(full.slice(-8, -4));
  const W = 600;
  const H = 160;
  const max = Math.max(1, ...w);
  const pts = w.map((x, n) => `${((n / Math.max(1, w.length - 1)) * W).toFixed(1)},${(H - 8 - (x / max) * (H - 28)).toFixed(1)}`).join(" ");
  const first = a.wochen[0]?.woche;
  const mid = a.wochen[Math.floor(a.wochen.length / 2)]?.woche;
  const lastW = a.wochen[a.wochen.length - 1]?.woche;

  return (
    <section id="ueberblick" className="scroll-mt-20 space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{tz.ratesHeading.replace("{month}", monthName)}</h2>
        <p className="text-sm text-neutral-600">
          {tz.ratesIntro.replace("{akquise}", day(a.stand.akquise))}
        </p>
      </div>

      {/* mandates and ad spend per inquiry are in "Are we on track?" above (WICH-21) – here only the rates and ROAS */}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rows.filter((r) => r.k !== "auftraege_monat" && r.k !== "kosten_lead").map((r) => {
          const z = a.ziele[r.k];
          const minimum = Number(z?.minimum ?? z?.wert ?? 0);
          const gelbBis = z?.gelb_bis != null ? Number(z.gelb_bis) : null;
          const { ziel, ausSchnitt } = zielInfo(r.k, minimum, a.monate ?? [], r.hoch);
          const f = ampelZiel(r.ist, minimum, ziel, r.hoch, gelbBis);
          const share = r.ist == null || !ziel ? 0 : Math.max(4, Math.min(100, r.hoch ? (r.ist / ziel) * 100 : (ziel / r.ist) * 100));
          const badge =
            f === "gruen" ? tz.onTarget : f === "gelb" ? (r.hoch ? tz.aboveMinimum : tz.overTarget) : f === "grau" ? tz.noData : r.hoch ? tz.belowMinimum : tz.overLimit.replace("{v}", r.f(gelbBis));
          return (
            <li key={r.k} className="card space-y-2 p-4">
              <p className="text-sm text-neutral-600">{tz.names[r.k]}</p>
              <p className="text-3xl font-bold tabular-nums">{r.f(r.ist)}</p>
              <div className="relative h-2 w-full rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                <div className={`h-full rounded-full ${AMPEL_BAR[f]}`} style={{ width: `${share.toFixed(0)}%` }} />
                {/* the minimum as a thin mark on the bar (the bar is full at the target) */}
                {r.hoch && ziel > minimum && (
                  <span className="absolute -top-1 h-4 w-0.5 bg-neutral-700 dark:bg-neutral-300" style={{ left: `${Math.min(100, (minimum / ziel) * 100).toFixed(0)}%` }} />
                )}
              </div>
              <p className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                <span className={`rounded-full px-2 py-0.5 font-medium ${AMPEL_BADGE[f]}`}>{badge}</span>
                {(ausSchnitt ? tz.targetAvg.replace("{range}", spanne) : tz.targetIsMinimum).replace("{v}", r.f(ziel))}
              </p>
              <p className="text-xs text-neutral-600">
                {(r.hoch ? tz.minimum : tz.maximum).replace("{v}", r.f(minimum))}
                {gelbBis != null && ` · ${tz.yellowUntil.replace("{v}", r.f(gelbBis))}`}
              </p>
              <p className="text-xs text-neutral-500">{r.basis}</p>
            </li>
          );
        })}
      </ul>

      <details className="card p-0">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-medium">
          <Pencil className="h-4 w-4" aria-hidden /> {tz.change}
        </summary>
        <form action={setZiele} className="grid gap-3 border-t border-neutral-200 p-3 sm:grid-cols-2 lg:grid-cols-3 dark:border-neutral-800">
          {rows.map((r) => {
            const z = a.ziele[r.k];
            const field = "w-full rounded-md border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950";
            // the fixed minimum (the target is calculated); for the cost per inquiry also the yellow limit
            return (
              <fieldset key={r.k} className="space-y-1 text-sm">
                <legend className="text-neutral-600">{tz.names[r.k]}</legend>
                <div className="flex gap-2">
                  <label className="flex-1 space-y-0.5">
                    <span className="block text-xs text-neutral-500">{r.hoch ? tz.formMinimum : tz.formMaximum}</span>
                    <input name={r.k} type="number" min="0.1" step="0.1" inputMode="decimal" defaultValue={Number(z?.minimum ?? z?.wert ?? "")} className={field} />
                  </label>
                  {r.k === "kosten_lead" && (
                    <label className="flex-1 space-y-0.5">
                      <span className="block text-xs text-neutral-500">{tz.formYellow}</span>
                      <input name={`${r.k}_gelb`} type="number" min="0.1" step="0.1" inputMode="decimal" defaultValue={z?.gelb_bis ?? ""} className={field} />
                    </label>
                  )}
                </div>
              </fieldset>
            );
          })}
          <div className="sm:col-span-2 lg:col-span-3">
            <button className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">{tz.save}</button>
            <span className="ml-3 text-xs text-neutral-500">{tz.origin}</span>
          </div>
        </form>
      </details>

      {/* seller leads per week */}
      <div className="card space-y-2 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">{tz.weeksHeading}</h3>
          <span className="text-xs text-neutral-500">{tz.weeksSub}</span>
        </div>
        <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label={tz.weeksHeading}>
          <polygon points={`0,${H} ${pts} ${W},${H}`} className="fill-brand/10" />
          <polyline points={pts} fill="none" strokeWidth="2" className="stroke-brand" vectorEffect="non-scaling-stroke" />
        </svg>
          {/* hover or tap a week for its number */}
          <HoverZonen tips={a.wochen.map((x, n) => `${tz.week.replace("{n}", String(kw(x.woche)))}${n === a.wochen.length - 1 ? ` (${tz.running})` : ""}: ${x.leads}`)} />
        </div>
        <div className="flex justify-between text-xs text-neutral-500">
          <span>{first ? tz.week.replace("{n}", String(kw(first))) : ""}</span>
          <span>{mid ? tz.week.replace("{n}", String(kw(mid))) : ""}</span>
          <span>{lastW ? `${tz.week.replace("{n}", String(kw(lastW)))} (${tz.running})` : ""}</span>
        </div>
        <p className="text-sm">
          <b>{tz.means}</b> {tz.weeksSentence.replace("{last}", num(last4)).replace("{prev}", num(prev4))}
        </p>
      </div>
      <p className="flex items-start gap-1.5 text-xs text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {tz.note}
      </p>
    </section>
  );
}
