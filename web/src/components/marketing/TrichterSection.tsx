// "Von der Anfrage zum Verkauf (Akquise)" – funnel with switch "Alle Quellen / Nur Meta", periods, cost per step,
// goal planner and quarters (Niclas + Caleb 04.12.2026, migration 0065). Admins only (inside the KPIs tab).
// Steps count cumulatively (a later step implies the earlier ones), so no step shows more than 100 %.
// The goal planner works backwards: houses wanted × (leads, appointments, … , spend per house sold in the period).
// No names – the import holds none. Nothing here goes to an AI.
import Link from "next/link";
import { Calculator, Info, Megaphone, Users } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";

export type TrichterParams = { q?: string; zr?: string; von?: string; bis?: string; ziel?: string };

type Schritte = { leads: number; termin: number; angenommen: number; auftrag: number; verkauft: number; kontakte_verkauft: number; provision: number };
type Quelle = { quelle: string; meta_art: "sicher" | "abgleich" | null; leads: number; termin: number; angenommen: number; auftrag: number; verkauft: number; provision: number };
type Quartal = { quartal: string; leads: number; termin: number; angenommen: number; auftrag: number; verkauft: number; provision: number; ausgaben: number };
type Antwort = {
  schritte: Schritte;
  meta_art: { sicher: number; abgleich: number };
  quellen: Quelle[];
  absagen: { grund: string; anzahl: number }[];
  ausgaben: number;
  quartale: Quartal[];
  stand: string | null;
};

const PERIODS = ["jahr", "quartal", "6m", "12m", "frei"] as const;
type Period = (typeof PERIODS)[number];
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const iso = (d: Date) => d.toISOString().slice(0, 10);

// period → [from, to] (dates in Berlin; "quartal" = the last FULL quarter)
function range(zr: Period, von?: string, bis?: string): [string, string] {
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Berlin" }));
  const y = today.getFullYear();
  if (zr === "jahr") return [`${y}-01-01`, iso(today)];
  if (zr === "quartal") {
    const q = Math.floor(today.getMonth() / 3); // current quarter 0–3
    const start = new Date(Date.UTC(q === 0 ? y - 1 : y, q === 0 ? 9 : (q - 1) * 3, 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 3, 0));
    return [iso(start), iso(end)];
  }
  if (zr === "frei" && isDate(von) && isDate(bis)) return von! <= bis! ? [von!, bis!] : [bis!, von!];
  const months = zr === "6m" ? 6 : 12;
  const start = new Date(today);
  start.setMonth(start.getMonth() - months);
  return [iso(start), iso(today)];
}

export async function TrichterSection({ params }: { params: TrichterParams }) {
  const { t, locale } = await getMessages();
  const tf = t.kennzahlen.trichter;
  const nurMeta = params.q === "meta";
  const zr: Period = PERIODS.includes(params.zr as Period) ? (params.zr as Period) : "12m";
  const [von, bis] = range(zr, params.von, params.bis);
  const ziel = Math.min(Math.max(Math.round(Number(params.ziel) || 20), 1), 500);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_trichter", { p_von: von, p_bis: bis, p_nur_meta: nurMeta });
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const a = data as Antwort;
  const s = a.schritte;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number | null | undefined) =>
    n == null || !Number.isFinite(n) ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const num = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "–" : Math.round(Number(n)).toLocaleString(loc));
  const pct = (x: number, y: number) => (y > 0 ? `${Math.round((100 * x) / y)} %` : "–");
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });
  const quarter = (d: string) => `Q${Math.floor(new Date(d).getUTCMonth() / 3) + 1} ${new Date(d).getUTCFullYear()}`;

  // links keep the other choices
  const href = (over: Partial<TrichterParams>) => {
    const p = new URLSearchParams({ tab: "kennzahlen", q: nurMeta ? "meta" : "alle", zr, ziel: String(ziel) });
    if (zr === "frei") { p.set("von", von); p.set("bis", bis); }
    for (const [k, v] of Object.entries(over)) if (v == null) p.delete(k); else p.set(k, v);
    return `/marketing?${p.toString()}#trichter`;
  };
  const chip = (active: boolean) =>
    `rounded-md border px-3 py-1 text-sm ${active ? "border-brand bg-brand/10 font-medium text-brand" : "border-neutral-300 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"}`;

  const steps = [
    { key: "leads", label: tf.steps.leads, role: null, n: s.leads },
    { key: "termin", label: tf.steps.termin, role: tf.roles.termin, n: s.termin },
    { key: "angenommen", label: tf.steps.angenommen, role: tf.roles.makler, n: s.angenommen },
    { key: "auftrag", label: tf.steps.auftrag, role: tf.roles.makler, n: s.auftrag },
    { key: "verkauft", label: tf.steps.verkauft, role: tf.roles.makler, n: s.kontakte_verkauft },
  ];

  // goal planner (Meta): per house sold in the period, ×ziel; range = one sale more / one sale less
  const sold = s.verkauft;
  const per = (x: number, sales: number) => (sales > 0 ? (x * ziel) / sales : NaN);
  const plan = [
    { label: tf.steps.leads, v: per(s.leads, sold), lo: per(s.leads, sold + 1), hi: per(s.leads, sold - 1), money: false },
    { label: tf.steps.termin, v: per(s.termin, sold), lo: per(s.termin, sold + 1), hi: per(s.termin, sold - 1), money: false },
    { label: tf.steps.angenommen, v: per(s.angenommen, sold), lo: per(s.angenommen, sold + 1), hi: per(s.angenommen, sold - 1), money: false },
    { label: tf.steps.auftrag, v: per(s.auftrag, sold), lo: per(s.auftrag, sold + 1), hi: per(s.auftrag, sold - 1), money: false },
    { label: tf.planBudget, v: per(a.ausgaben, sold), lo: per(a.ausgaben, sold + 1), hi: per(a.ausgaben, sold - 1), money: true },
  ];
  const th = "px-3 py-2 text-left font-medium";
  const thr = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-2";
  const tdr = "px-3 py-2 text-right tabular-nums";

  return (
    <div id="trichter" className="scroll-mt-20 space-y-4">
      {/* switch + period */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href={href({ q: "alle" })} className={chip(!nurMeta)} aria-current={!nurMeta ? "true" : undefined}>
          <Users className="mr-1 inline h-4 w-4" aria-hidden /> {tf.all}
        </Link>
        <Link href={href({ q: "meta" })} className={chip(nurMeta)} aria-current={nurMeta ? "true" : undefined}>
          <Megaphone className="mr-1 inline h-4 w-4" aria-hidden /> {tf.meta}
        </Link>
        <span className="mx-2 h-5 w-px bg-neutral-300 dark:bg-neutral-700" aria-hidden />
        {PERIODS.filter((p) => p !== "frei").map((p) => (
          <Link key={p} href={href({ zr: p, von: undefined, bis: undefined })} className={chip(zr === p)}>
            {tf.periods[p]}
          </Link>
        ))}
        <form action="/marketing" className="flex flex-wrap items-center gap-1 text-sm">
          <input type="hidden" name="tab" value="kennzahlen" />
          <input type="hidden" name="q" value={nurMeta ? "meta" : "alle"} />
          <input type="hidden" name="zr" value="frei" />
          <input type="hidden" name="ziel" value={ziel} />
          <input type="date" name="von" defaultValue={von} aria-label={tf.from} className="rounded-md border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950" />
          <span>–</span>
          <input type="date" name="bis" defaultValue={bis} aria-label={tf.to} className="rounded-md border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950" />
          <button className={chip(zr === "frei")}>{tf.periods.frei}</button>
        </form>
      </div>
      <p className="text-xs text-neutral-500">
        {tf.periodLine.replace("{von}", day(von)).replace("{bis}", day(bis))}
        {a.stand ? ` · ${t.kennzahlen.acq.stand.replace("{day}", day(a.stand))}` : ""}
      </p>
      {nurMeta && (
        <p className="text-sm text-neutral-600">
          {tf.metaMix.replace("{sicher}", num(a.meta_art.sicher)).replace("{abgleich}", num(a.meta_art.abgleich))}
        </p>
      )}

      {/* funnel */}
      <div className="card space-y-3 p-4">
        {steps.map((st, i) => {
          const prev = i > 0 ? steps[i - 1].n : null;
          return (
            <div key={st.key} className="grid items-center gap-2 text-sm md:grid-cols-[14rem_1fr_auto]">
              <div>
                <p className="font-medium">{st.label}</p>
                {st.role && <p className="text-xs text-neutral-500">{tf.role}: {st.role}</p>}
              </div>
              <div className="h-6 rounded bg-neutral-100 dark:bg-neutral-900" aria-hidden>
                <div className="h-6 rounded bg-brand/70" style={{ width: `${s.leads > 0 ? Math.max((100 * st.n) / s.leads, st.n > 0 ? 1 : 0) : 0}%` }} />
              </div>
              <div className="flex gap-4 tabular-nums md:justify-end">
                <span className="w-12 text-right font-semibold">{num(st.n)}</span>
                <span className="w-28 text-right text-neutral-600">{prev == null ? "" : `${pct(st.n, prev)} ${tf.ofPrev}`}</span>
                {nurMeta && <span className="w-28 text-right text-neutral-600">{st.n > 0 ? `${eur(a.ausgaben / st.n)} ${tf.each}` : "–"}</span>}
              </div>
            </div>
          );
        })}
        <p className="border-t border-neutral-100 pt-2 text-sm dark:border-neutral-800">
          {tf.totals.replace("{houses}", num(s.verkauft)).replace("{commission}", eur(s.provision))}
          {nurMeta && ` · ${tf.spend.replace("{spend}", eur(a.ausgaben))}`}
        </p>
      </div>
      {a.absagen.length > 0 && (
        <p className="text-xs text-neutral-500">
          {tf.rejections}: {a.absagen.map((r) => `${r.grund} (${num(r.anzahl)})`).join(" · ")}
        </p>
      )}

      {/* goal planner (Meta) */}
      {nurMeta && (
        <div className="card space-y-3 p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <Calculator className="h-5 w-5 text-brand" aria-hidden /> {tf.planHeading}
          </h3>
          <form action="/marketing" className="flex flex-wrap items-center gap-2 text-sm">
            <input type="hidden" name="tab" value="kennzahlen" />
            <input type="hidden" name="q" value="meta" />
            <input type="hidden" name="zr" value={zr} />
            {zr === "frei" && <><input type="hidden" name="von" value={von} /><input type="hidden" name="bis" value={bis} /></>}
            <label htmlFor="ziel">{tf.planQuestion}</label>
            <input id="ziel" type="number" name="ziel" min={1} max={500} defaultValue={ziel} className="w-20 rounded-md border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950" />
            <button className="rounded-md bg-neutral-900 px-3 py-1 font-medium text-white hover:bg-neutral-700">{tf.planCalc}</button>
          </form>
          {sold === 0 ? (
            <p className="text-sm text-neutral-600">{tf.planNoSale}</p>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead className="text-neutral-500">
                  <tr><th className={th}>{tf.planNeed.replace("{n}", num(ziel))}</th><th className={thr}>{tf.planValue}</th><th className={thr}>{tf.planRange}</th></tr>
                </thead>
                <tbody>
                  {plan.map((r) => (
                    <tr key={r.label} className="border-t border-neutral-100 dark:border-neutral-800">
                      <td className={td}>{r.label}</td>
                      <td className={`${tdr} font-semibold`}>{r.money ? eur(r.v) : num(r.v)}</td>
                      <td className={tdr}>{r.money ? `${eur(r.lo)} – ${Number.isFinite(r.hi) ? eur(r.hi) : "?"}` : `${num(r.lo)} – ${Number.isFinite(r.hi) ? num(r.hi) : "?"}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="flex items-start gap-1.5 text-xs text-neutral-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                {tf.planNote.replace("{sold}", num(sold))}
              </p>
            </>
          )}
        </div>
      )}

      {/* per source */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900">
            <tr>
              <th className={th}>{t.kennzahlen.acq.source}</th>
              {nurMeta && <th className={th}>{tf.metaCol}</th>}
              <th className={thr}>{tf.steps.leads}</th>
              <th className={thr}>{tf.steps.termin}</th>
              <th className={thr}>{tf.steps.angenommen}</th>
              <th className={thr}>{tf.steps.auftrag}</th>
              <th className={thr}>{t.kennzahlen.acq.leadToMandate}</th>
              <th className={thr}>{t.kennzahlen.acq.sold}</th>
              <th className={thr}>{t.kennzahlen.acq.commission}</th>
            </tr>
          </thead>
          <tbody>
            {a.quellen.map((q) => (
              <tr key={q.quelle} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                <td className={td}>{q.quelle}</td>
                {nurMeta && <td className={`${td} text-xs text-neutral-600`}>{q.meta_art ? tf.metaArt[q.meta_art] : "–"}</td>}
                <td className={tdr}>{num(q.leads)}</td>
                <td className={tdr}>{num(q.termin)}</td>
                <td className={tdr}>{num(q.angenommen)}</td>
                <td className={tdr}>{num(q.auftrag)}</td>
                <td className={`${tdr} font-medium`}>{pct(q.auftrag, q.leads)}</td>
                <td className={tdr}>{num(q.verkauft)}</td>
                <td className={`${tdr} font-medium`}>{eur(q.provision)}</td>
              </tr>
            ))}
            {a.quellen.length === 0 && (
              <tr><td className={td} colSpan={9}>{tf.empty}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* quarters (Meta) */}
      {nurMeta && a.quartale.length > 0 && (
        <>
          <h3 className="pt-2 font-semibold">{tf.quartersHeading}</h3>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900">
                <tr>
                  <th className={th}>{tf.quarter}</th>
                  <th className={thr}>{t.kennzahlen.cols.spend}</th>
                  <th className={thr}>{tf.steps.leads}</th>
                  <th className={thr}>{tf.steps.termin}</th>
                  <th className={thr}>{tf.steps.auftrag}</th>
                  <th className={thr}>{t.kennzahlen.acq.sold}</th>
                  <th className={thr}>{tf.costPerLead}</th>
                  <th className={thr}>{tf.costPerHouse}</th>
                </tr>
              </thead>
              <tbody>
                {[...a.quartale].reverse().map((r) => (
                  <tr key={r.quartal} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                    <td className={td}>{quarter(r.quartal)}</td>
                    <td className={tdr}>{eur(r.ausgaben)}</td>
                    <td className={tdr}>{num(r.leads)}</td>
                    <td className={tdr}>{num(r.termin)}</td>
                    <td className={tdr}>{num(r.auftrag)}</td>
                    <td className={tdr}>{num(r.verkauft)}</td>
                    <td className={tdr}>{r.leads > 0 ? eur(r.ausgaben / r.leads) : "–"}</td>
                    <td className={`${tdr} font-medium`}>{r.verkauft > 0 ? eur(r.ausgaben / r.verkauft) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="flex items-start gap-1.5 text-xs text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {nurMeta ? tf.noteMeta : tf.noteAll}
      </p>
    </div>
  );
}
