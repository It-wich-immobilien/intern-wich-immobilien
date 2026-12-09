// KPI overview after Niclas's prototype (Fassung 6, "Zahlen › Überblick"), WICH-7.5, migrations 0071/0081:
// six targets with a traffic light, and seller leads per week. Admins only (inside the KPIs tab).
// Targets of 09.12.2026 (Niclas): minimum + target for the rates and mandates, 375 € / 500 € for costs, ROAS ≥ 6
// instead of ad spend per mandate. Light: green from the target, yellow from three quarters, otherwise red.
import { Pencil, Info } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { setZiele } from "@/lib/marketing/zielActions";
import { AMPEL_BADGE, AMPEL_BAR, ampel } from "@/lib/marketing/ampel";

export type ZielKey = "auftraege_monat" | "lead_termin" | "termin_auftrag" | "lead_auftrag" | "kosten_lead" | "roas";
export type UeberblickAntwort = {
  ziele: Record<ZielKey | "kosten_auftrag", { wert: number; minimum: number | null; gelb_bis: number | null; geaendert_am: string }>;
  monat: string;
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
  const year = new Date(a.jahr).getUTCFullYear();
  const div = (x: number, y: number, f = 1) => (y > 0 ? (x * f) / y : null);
  const i = a.ist;

  // the six targets: actual value, direction (hoch = higher is better), format and where the number comes from
  const rows: { k: ZielKey; ist: number | null; hoch: boolean; f: (n: number | null) => string; basis: string }[] = [
    { k: "auftraege_monat", ist: i.auftraege_monat, hoch: true, f: num, basis: tz.basis.month.replace("{month}", monthName).replace("{n}", String(i.auftraege_laufend)) },
    { k: "lead_termin", ist: div(i.termine, i.leads, 100), hoch: true, f: pct, basis: tz.basis.akquise.replace("{year}", String(year)) },
    { k: "termin_auftrag", ist: div(i.auftraege, i.termine, 100), hoch: true, f: pct, basis: tz.basis.akquise.replace("{year}", String(year)) },
    { k: "lead_auftrag", ist: div(i.auftraege, i.leads, 100), hoch: true, f: pct, basis: tz.basis.akquise.replace("{year}", String(year)) },
    { k: "kosten_lead", ist: div(i.meta_ausgaben_jahr, i.meta_verkaeufer_leads_jahr), hoch: false, f: eur, basis: tz.basis.meta.replace("{year}", String(year)) },
    // ROAS needs commission rate, origin and withdrawals from the Akquise data (WICH-18): grey until then, no estimate
    { k: "roas", ist: null, hoch: true, f: num, basis: tz.basis.roasLater },
  ];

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
        <h2 className="text-lg font-semibold">{tz.heading}</h2>
        <p className="text-sm text-neutral-600">
          {tz.intro.replace("{akquise}", day(a.stand.akquise)).replace("{onoffice}", day(a.stand.onoffice)).replace("{meta}", day(a.stand.meta))}
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => {
          const z = a.ziele[r.k];
          const ziel = Number(z?.wert ?? 0);
          const minimum = z?.minimum != null ? Number(z.minimum) : null;
          const gelbBis = z?.gelb_bis != null ? Number(z.gelb_bis) : null;
          const f = ampel(r.ist, ziel, r.hoch, gelbBis);
          const share = r.ist == null ? 0 : Math.max(4, Math.min(100, r.hoch ? (r.ist / ziel) * 100 : (ziel / r.ist) * 100));
          const unterMin = minimum != null && r.ist != null && r.ist < minimum;
          return (
            <li key={r.k} className="card space-y-2 p-4">
              <p className="text-sm text-neutral-600">{tz.names[r.k]}</p>
              <p className="text-3xl font-bold tabular-nums">{r.f(r.ist)}</p>
              <div className="relative h-2 w-full rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                <div className={`h-full rounded-full ${AMPEL_BAR[f]}`} style={{ width: `${share.toFixed(0)}%` }} />
                {/* the minimum as a thin mark on the bar (the bar is full at the target) */}
                {minimum != null && ziel > 0 && (
                  <span className="absolute -top-1 h-4 w-0.5 bg-neutral-700 dark:bg-neutral-300" style={{ left: `${Math.min(100, (minimum / ziel) * 100).toFixed(0)}%` }} />
                )}
              </div>
              <p className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                <span className={`rounded-full px-2 py-0.5 font-medium ${AMPEL_BADGE[f]}`}>
                  {f === "gruen" ? tz.onTarget : f === "gelb" ? tz.close : f === "grau" ? tz.noData : r.hoch ? tz.below : tz.above}
                </span>
                {(r.hoch ? tz.targetMin : tz.targetMax).replace("{v}", r.f(ziel))}
                {minimum != null && <span>· {tz.minimum.replace("{v}", r.f(minimum))}</span>}
                {gelbBis != null && <span>· {tz.yellowUntil.replace("{v}", r.f(gelbBis))}</span>}
              </p>
              {unterMin && <p className="text-xs font-medium text-red-700 dark:text-red-400">{tz.belowMinimum}</p>}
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
            // second field: minimum for the rates and mandates, yellow limit for the cost per inquiry
            const zweit = r.k === "kosten_lead" ? "gelb" : r.k === "roas" ? null : "min";
            return (
              <fieldset key={r.k} className="space-y-1 text-sm">
                <legend className="text-neutral-600">{tz.names[r.k]}</legend>
                <div className="flex gap-2">
                  <label className="flex-1 space-y-0.5">
                    <span className="block text-xs text-neutral-500">{tz.formTarget} ({r.hoch ? tz.min : tz.max})</span>
                    <input name={r.k} type="number" min="0.1" step="0.1" inputMode="decimal" defaultValue={Number(z?.wert ?? "")} className={field} />
                  </label>
                  {zweit && (
                    <label className="flex-1 space-y-0.5">
                      <span className="block text-xs text-neutral-500">{zweit === "min" ? tz.formMinimum : tz.formYellow}</span>
                      <input
                        name={`${r.k}_${zweit}`}
                        type="number"
                        min="0.1"
                        step="0.1"
                        inputMode="decimal"
                        defaultValue={(zweit === "min" ? z?.minimum : z?.gelb_bis) ?? ""}
                        className={field}
                      />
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
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label={tz.weeksHeading}>
          <polygon points={`0,${H} ${pts} ${W},${H}`} className="fill-brand/10" />
          <polyline points={pts} fill="none" strokeWidth="2" className="stroke-brand" vectorEffect="non-scaling-stroke" />
        </svg>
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
