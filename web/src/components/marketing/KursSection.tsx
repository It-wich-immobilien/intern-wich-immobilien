// "Are we on track?" (Niclas 09.12.2026, WICH-21) – first section of the KPIs tab.
// Running month: mandates (working days, against the target), seller leads and ad spend (calendar days, against
// what is usual), ad spend per inquiry from Meta (against 375 € / 500 €). Each with: so far, forecast to the month's
// end, and the same days in the last three months and in the same month last year. Below: the running year.
// Arithmetic: lib/marketing/kurs.ts; daily numbers: kennzahlen_kurs() (0086); targets: kennzahlen_ueberblick (0083).
import { TrendingDown, TrendingUp, Minus, Hourglass } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import type { UeberblickAntwort } from "@/components/marketing/ZieleUeberblick";
import { AMPEL_BADGE, ampelZiel, type Ampel } from "@/lib/marketing/ampel";
import { zielInfo } from "@/lib/marketing/ziele";
import { jahresKurs, kursAmpel, monatsAnfang, monatsKurs, summe, type Kurs, type KursDaten } from "@/lib/marketing/kurs";

export async function KursSection() {
  const { t, locale } = await getMessages();
  const tk = t.kennzahlen.kurs;
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const supabase = await createClient();
  const [{ data: kd, error: e1 }, { data: ue, error: e2 }] = await Promise.all([supabase.rpc("kennzahlen_kurs"), supabase.rpc("kennzahlen_ueberblick")]);
  if (e1 || e2 || !kd || !ue) return <Alert kind="error">{t.kennzahlen.loadError} ({e1?.message ?? e2?.message ?? ""})</Alert>;
  const k = kd as KursDaten;
  const a = ue as UeberblickAntwort;

  const num = (n: number | null, d = 0) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { maximumFractionDigits: d }));
  const eur = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const mon = (iso: string, year = false) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
  const tagTxt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" });
  const monatName = new Date(`${monatsAnfang(k.heute)}T12:00:00Z`).toLocaleDateString(loc, { month: "long", timeZone: "UTC" });
  const jahr = k.heute.slice(0, 4);

  // mandates: target = average of three months, never below the minimum (0083)
  const minA = Number(a.ziele.auftraege_monat?.minimum ?? a.ziele.auftraege_monat?.wert ?? 0);
  const zielA = zielInfo("auftraege_monat", minA, a.monate ?? [], true).ziel;
  const auftraege = monatsKurs(k, "auftraege", true, zielA);
  const leads = monatsKurs(k, "leads", false, null);
  const ausgaben = monatsKurs(k, "ausgaben", false, null);
  const leadsMeta = monatsKurs(k, "leads_meta", false, null);

  // ad spend per inquiry from Meta: same day ranges, spend ÷ Meta seller leads
  const minK = Number(a.ziele.kosten_lead?.minimum ?? a.ziele.kosten_lead?.wert ?? 0);
  const gelbK = a.ziele.kosten_lead?.gelb_bis != null ? Number(a.ziele.kosten_lead.gelb_bis) : null;
  const zielK = zielInfo("kosten_lead", minK, a.monate ?? [], false).ziel;
  const kosten = leadsMeta.sofar > 0 ? ausgaben.sofar / leadsMeta.sofar : null;
  const kostenVergleich = ausgaben.vergleiche.map((v, i) => {
    const l = leadsMeta.vergleiche[i];
    return { ...v, wert: v.wert != null && l.wert ? v.wert / l.wert : null };
  });

  // usual month = average of the three full months before; up/down against the forecast
  const ueblich = (x: Kurs) => {
    const w = x.vergleiche.slice(0, 3).map((v) => v.ganzerMonat);
    return w.every((v) => v != null) ? (w as number[]).reduce((s, v) => s + v, 0) / 3 : null;
  };
  const trend = (x: Kurs, mehrIstGut: boolean) => {
    const u = ueblich(x);
    if (x.prognose == null || u == null || u === 0) return null;
    const r = x.prognose / u;
    const dir = r > 1.1 ? "up" : r < 0.9 ? "down" : "same";
    const good = dir === "same" ? null : (dir === "up") === mehrIstGut;
    return { dir, u, good };
  };

  const badge = (f: Ampel, text: string) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${AMPEL_BADGE[f]}`}>{text}</span>;
  const tooEarly = (
    <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600 dark:bg-neutral-800">
      <Hourglass className="h-3 w-3" aria-hidden /> {tk.tooEarly}
    </span>
  );
  const vergleichListe = (vs: { label: string; monat: string; bisTag: string; wert: number | null; ganzerMonat: number | null }[], f: (n: number | null) => string, ganz = true) => (
    <ul className="space-y-0.5 text-xs text-neutral-600">
      {vs.map((v) => (
        <li key={v.label} className="flex justify-between gap-2">
          <span>{tk.untilDay.replace("{month}", mon(v.monat, v.label === "vj")).replace("{d}", tagTxt(v.bisTag))}</span>
          <span className="tabular-nums">
            <b className="text-neutral-800 dark:text-neutral-200">{f(v.wert)}</b>
            {ganz && v.ganzerMonat != null && <span className="text-neutral-500"> · {tk.wholeMonth.replace("{v}", f(v.ganzerMonat))}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
  const trendZeile = (x: Kurs, mehrIstGut: boolean, f: (n: number | null) => string) => {
    const tr = trend(x, mehrIstGut);
    if (!tr) return null;
    const Icon = tr.dir === "up" ? TrendingUp : tr.dir === "down" ? TrendingDown : Minus;
    const tone = tr.good == null ? "text-neutral-600" : tr.good ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400";
    return (
      <p className={`flex items-center gap-1 text-xs ${tone}`}>
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {(tr.dir === "up" ? tk.aboveUsual : tr.dir === "down" ? tk.belowUsual : tk.likeUsual).replace("{v}", f(tr.u))}
      </p>
    );
  };
  const fA = kursAmpel(auftraege, zielA, minA);
  const fK = ampelZiel(kosten, minK, zielK, false, gelbK);
  const yA = jahresKurs(k, "auftraege", true, zielA);
  const yL = jahresKurs(k, "leads", false, null);
  const yS = jahresKurs(k, "ausgaben", false, null);
  const yLm = jahresKurs(k, "leads_meta", false, null);
  const bisTxt = tagTxt(k.bis);

  return (
    <section id="kurs" className="scroll-mt-20 space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{tk.heading.replace("{month}", monatName)}</h2>
        <p className="text-sm text-neutral-600">{tk.intro.replace("{d}", bisTxt)}</p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* mandates */}
        <li className="card space-y-2 p-4">
          <p className="text-sm text-neutral-600">{tk.mandates}</p>
          <p className="text-3xl font-bold tabular-nums">
            {num(auftraege.sofar)} <span className="text-base font-normal text-neutral-500">{tk.soFar.replace("{d}", bisTxt)}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {auftraege.zuFrueh ? tooEarly : badge(fA, fA === "gruen" ? tk.onTrack : fA === "gelb" ? tk.onlyMinimum : tk.offTrack)}
          </div>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">
            {tk.neededByNow.replace("{v}", num(auftraege.sollBisHeute, 1)).replace("{ziel}", num(zielA, 1))}
          </p>
          {auftraege.prognose != null && <p className="text-xs text-neutral-700 dark:text-neutral-300">{tk.forecast.replace("{v}", num(auftraege.prognose))}</p>}
          <p className="text-xs text-neutral-500">{tk.workdays.replace("{n}", String(auftraege.vergangen)).replace("{m}", String(auftraege.gesamt))}</p>
          {vergleichListe(auftraege.vergleiche, (n) => num(n))}
        </li>

        {/* seller leads */}
        <li className="card space-y-2 p-4">
          <p className="text-sm text-neutral-600">{tk.leads}</p>
          <p className="text-3xl font-bold tabular-nums">
            {num(leads.sofar)} <span className="text-base font-normal text-neutral-500">{tk.soFar.replace("{d}", bisTxt)}</span>
          </p>
          {leads.zuFrueh ? <div>{tooEarly}</div> : leads.prognose != null && <p className="text-xs text-neutral-700 dark:text-neutral-300">{tk.forecast.replace("{v}", num(leads.prognose))}</p>}
          {trendZeile(leads, true, (n) => num(n))}
          <p className="text-xs text-neutral-500">{tk.noTarget}</p>
          {vergleichListe(leads.vergleiche, (n) => num(n))}
        </li>

        {/* ad spend */}
        <li className="card space-y-2 p-4">
          <p className="text-sm text-neutral-600">{tk.spend}</p>
          <p className="text-3xl font-bold tabular-nums">
            {eur(ausgaben.sofar)} <span className="text-base font-normal text-neutral-500">{tk.soFar.replace("{d}", bisTxt)}</span>
          </p>
          {ausgaben.zuFrueh ? <div>{tooEarly}</div> : ausgaben.prognose != null && <p className="text-xs text-neutral-700 dark:text-neutral-300">{tk.forecast.replace("{v}", eur(ausgaben.prognose))}</p>}
          {trendZeile(ausgaben, false, eur)}
          <p className="text-xs text-neutral-500">{tk.noBudget}</p>
          {vergleichListe(ausgaben.vergleiche, eur)}
        </li>

        {/* ad spend per inquiry from Meta */}
        <li className="card space-y-2 p-4">
          <p className="text-sm text-neutral-600">{tk.costPerInquiry}</p>
          <p className="text-3xl font-bold tabular-nums">
            {eur(kosten)} <span className="text-base font-normal text-neutral-500">{tk.soFar.replace("{d}", bisTxt)}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {ausgaben.zuFrueh ? tooEarly : badge(fK, fK === "gruen" ? t.kennzahlen.ziele.onTarget : fK === "gelb" ? t.kennzahlen.ziele.overTarget : fK === "grau" ? t.kennzahlen.ziele.noData : t.kennzahlen.ziele.overLimit.replace("{v}", eur(gelbK)))}
          </div>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">
            {tk.costLine.replace("{s}", eur(ausgaben.sofar)).replace("{n}", num(leadsMeta.sofar)).replace("{ziel}", eur(zielK))}
          </p>
          <p className="text-xs text-neutral-500">{tk.preliminary}</p>
          {vergleichListe(kostenVergleich, eur, false)}
        </li>
      </ul>

      {/* the running year */}
      <div className="card space-y-2 p-4">
        <h3 className="font-semibold">{tk.yearHeading.replace("{y}", jahr).replace("{d}", bisTxt)}</h3>
        <div className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-0.5">
            <p className="text-neutral-600">{tk.mandates}</p>
            <p>
              <b className="text-xl tabular-nums">{num(yA.sofar)}</b> <span className="text-xs text-neutral-500">{tk.neededYear.replace("{v}", num(yA.sollBisHeute))}</span>
            </p>
            {yA.prognose != null && <p className="text-xs text-neutral-700 dark:text-neutral-300">{tk.forecastYear.replace("{v}", num(yA.prognose))}</p>}
            <p className="text-xs text-neutral-600">{tk.lastYear.replace("{v}", num(yA.vorjahrBisHeute)).replace("{all}", num(yA.vorjahrGanz))}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-neutral-600">{tk.leads}</p>
            <p><b className="text-xl tabular-nums">{num(yL.sofar)}</b></p>
            {yL.prognose != null && <p className="text-xs text-neutral-700 dark:text-neutral-300">{tk.forecastYear.replace("{v}", num(yL.prognose))}</p>}
            <p className="text-xs text-neutral-600">{tk.lastYear.replace("{v}", num(yL.vorjahrBisHeute)).replace("{all}", num(yL.vorjahrGanz))}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-neutral-600">{tk.spend}</p>
            <p><b className="text-xl tabular-nums">{eur(yS.sofar)}</b></p>
            {yS.prognose != null && <p className="text-xs text-neutral-700 dark:text-neutral-300">{tk.forecastYear.replace("{v}", eur(yS.prognose))}</p>}
            <p className="text-xs text-neutral-600">{tk.lastYear.replace("{v}", eur(yS.vorjahrBisHeute)).replace("{all}", eur(yS.vorjahrGanz))}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-neutral-600">{tk.costPerInquiry}</p>
            <p><b className="text-xl tabular-nums">{eur(yLm.sofar ? yS.sofar / yLm.sofar : null)}</b></p>
            <p className="text-xs text-neutral-600">
              {tk.lastYearSame.replace("{v}", eur(yLm.vorjahrBisHeute && yS.vorjahrBisHeute != null ? yS.vorjahrBisHeute / yLm.vorjahrBisHeute : null))}
            </p>
          </div>
        </div>
      </div>
      <p className="text-xs text-neutral-500">
        {tk.note} {summe(k, "leads", `${Number(jahr) - 1}-01-01`, `${Number(jahr) - 1}-01-01`) == null && tk.noDataBefore.replace("{d}", k.erste.leads ? tagTxt(k.erste.leads) : "–")}
      </p>
    </section>
  );
}
