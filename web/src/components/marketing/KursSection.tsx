// "Are we on track?" (Niclas 09.12.2026, WICH-21) – first section of the KPIs tab, compact (Caleb 09.12.: less noise).
// One tile per figure for the running month: NOW · AT THIS PACE (forecast to the month's end) · GOAL (or the usual
// month), one badge, small bars for the same days in the last three months and this month (hover or tap a bar for the
// exact numbers), and one footer line for the year. The explanations are folded away at the bottom.
// Arithmetic: lib/marketing/kurs.ts; daily numbers: kennzahlen_kurs() (0086); targets: kennzahlen_ueberblick (0083).
import { Info } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import type { UeberblickAntwort } from "@/components/marketing/ZieleUeberblick";
import { AMPEL_BADGE, ampelZiel, type Ampel } from "@/lib/marketing/ampel";
import { zielInfo } from "@/lib/marketing/ziele";
import { jahresKurs, kursAmpel, monatsAnfang, monatsKurs, type Kurs, type KursDaten } from "@/lib/marketing/kurs";

// a cost per inquiry from fewer leads than this says little – shown grey instead of red
const WENIG_LEADS = 5;

type Balken = { label: string; wert: number | null; ganz: number | null; aktuell?: boolean; tip: string };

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
  const mon = (iso: string, year = false) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { month: "short", ...(year ? { year: "2-digit" } : {}), timeZone: "UTC" });
  const tagTxt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" });
  const tagNr = (iso: string) => Number(iso.slice(8, 10));
  const monatName = new Date(`${monatsAnfang(k.heute)}T12:00:00Z`).toLocaleDateString(loc, { month: "long", timeZone: "UTC" });
  const bisTxt = tagTxt(k.bis);

  // targets: mandates = average of three months (never below the minimum); cost per inquiry = at most 375 €, yellow to 500 €
  const minA = Number(a.ziele.auftraege_monat?.minimum ?? a.ziele.auftraege_monat?.wert ?? 0);
  const zielA = zielInfo("auftraege_monat", minA, a.monate ?? [], true).ziel;
  const minK = Number(a.ziele.kosten_lead?.minimum ?? a.ziele.kosten_lead?.wert ?? 0);
  const gelbK = a.ziele.kosten_lead?.gelb_bis != null ? Number(a.ziele.kosten_lead.gelb_bis) : null;
  const zielK = zielInfo("kosten_lead", minK, a.monate ?? [], false).ziel;

  const auftraege = monatsKurs(k, "auftraege", true, zielA);
  const leads = monatsKurs(k, "leads", false, null);
  const ausgaben = monatsKurs(k, "ausgaben", false, null);
  const leadsMeta = monatsKurs(k, "leads_meta", false, null);
  const kosten = leadsMeta.sofar > 0 ? ausgaben.sofar / leadsMeta.sofar : null;
  const kostenPrognose = leadsMeta.prognose && ausgaben.prognose != null ? ausgaben.prognose / leadsMeta.prognose : null;

  // the usual month = average of the two full months before (Caleb 09.12.: two months, like the bars)
  const ueblich = (x: Kurs) => {
    const w = x.vergleiche.slice(0, 2).map((v) => v.ganzerMonat);
    return w.every((v) => v != null) ? (w as number[]).reduce((s, v) => s + v, 0) / 2 : null;
  };
  const verlauf = (x: Kurs, u: number | null): { f: Ampel; text: string } => {
    if (x.zuFrueh || x.prognose == null) return { f: "grau", text: tk.tooEarly };
    if (u == null || u === 0) return { f: "grau", text: tk.noCompare };
    const r = x.prognose / u;
    return r > 1.1 ? { f: "gruen", text: tk.aboveUsualShort } : r < 0.9 ? { f: "gelb", text: tk.belowUsualShort } : { f: "grau", text: tk.likeUsualShort };
  };

  // small bars: same days in the last two months + this month; hover/tap shows the numbers
  const balken = (x: Kurs, f: (n: number | null) => string, current: number | null, wert?: (i: number) => number | null): Balken[] => [
    ...x.vergleiche.slice(0, 2).reverse().map((v, i) => {
      const w = wert ? wert(1 - i) : v.wert;
      return {
        label: mon(v.monat),
        wert: w,
        ganz: v.ganzerMonat,
        tip: tk.barTip.replace("{month}", mon(v.monat, false)).replace("{d}", String(tagNr(v.bisTag))).replace("{v}", f(w)) +
          (v.ganzerMonat != null && !wert ? ` · ${tk.wholeMonth.replace("{v}", f(v.ganzerMonat))}` : ""),
      };
    }),
    { label: mon(monatsAnfang(k.heute)), wert: current, ganz: null, aktuell: true, tip: tk.barTipNow.replace("{d}", String(tagNr(k.bis))).replace("{v}", f(current)) },
  ];
  const vj = (x: Kurs, f: (n: number | null) => string, wert?: number | null) => {
    const v = x.vergleiche[3];
    return tk.lastYearMonth.replace("{month}", mon(v.monat, true)).replace("{v}", f(wert !== undefined ? wert : v.wert));
  };

  const BalkenReihe = ({ items }: { items: Balken[] }) => {
    const max = Math.max(1, ...items.map((b) => b.wert ?? 0));
    return (
      <div className="mt-2 flex h-14 items-end gap-1.5">
        {items.map((b, i) => (
          <div key={i} tabIndex={0} aria-label={b.tip} className="group relative flex h-full flex-1 cursor-default flex-col items-center justify-end outline-none">
            {/* tooltip: shown on hover and on focus (tap on a phone) */}
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-[14rem] rounded-md bg-neutral-900 px-2 py-1 text-xs text-white shadow group-hover:block group-focus:block dark:bg-neutral-100 dark:text-neutral-900"
            >
              {b.tip}
            </span>
            <i
              className={`block w-3/4 rounded-t ${b.aktuell ? "bg-brand" : "bg-neutral-300 group-hover:bg-neutral-400 dark:bg-neutral-700"}`}
              style={{ height: `${b.wert == null ? 0 : Math.max(3, (b.wert / max) * 36)}px` }}
            />
            <span className="mt-0.5 text-[11px] text-neutral-500">{b.label}</span>
          </div>
        ))}
      </div>
    );
  };

  // one tile: now · at this pace · goal / usual
  const Kachel = (p: {
    titel: string;
    jetzt: string;
    tempo: string;
    zielLabel: string;
    ziel: string;
    badge: { f: Ampel; text: string };
    bars: Balken[];
    fuss: string;
    klein?: boolean; // euro amounts: smaller so they stay on one line
  }) => (
    <li className="card flex flex-col p-4">
      <p className="text-sm text-neutral-600">{p.titel}</p>
      <dl className="mt-1 grid grid-cols-3 gap-x-3 gap-y-1">
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-neutral-500">{tk.now}</dt>
          <dd className={`whitespace-nowrap font-bold tabular-nums ${p.klein ? "text-lg" : "text-2xl"}`}>{p.jetzt}</dd>
        </div>
        <div>
          <dt className="whitespace-nowrap text-[11px] uppercase tracking-wide text-neutral-500">{tk.atThisPace}</dt>
          <dd className={`whitespace-nowrap font-bold tabular-nums text-brand ${p.klein ? "text-lg" : "text-2xl"}`}>{p.tempo}</dd>
        </div>
        <div>
          <dt className="whitespace-nowrap text-[11px] uppercase tracking-wide text-neutral-500">{p.zielLabel}</dt>
          <dd className={`whitespace-nowrap font-bold tabular-nums text-neutral-500 ${p.klein ? "text-lg" : "text-2xl"}`}>{p.ziel}</dd>
        </div>
      </dl>
      <p className="mt-1">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${AMPEL_BADGE[p.badge.f]}`}>{p.badge.text}</span>
      </p>
      <BalkenReihe items={p.bars} />
      <p className="mt-2 border-t border-neutral-100 pt-1.5 text-xs text-neutral-500 dark:border-neutral-800">{p.fuss}</p>
    </li>
  );

  const fA = auftraege.zuFrueh ? ("grau" as Ampel) : kursAmpel(auftraege, zielA, minA);
  const wenige = leadsMeta.sofar < WENIG_LEADS;
  const fK: Ampel = ausgaben.zuFrueh || wenige ? "grau" : ampelZiel(kosten, minK, zielK, false, gelbK);
  const yA = jahresKurs(k, "auftraege", true, zielA);
  const yL = jahresKurs(k, "leads", false, null);
  const yS = jahresKurs(k, "ausgaben", false, null);
  const yLm = jahresKurs(k, "leads_meta", false, null);
  const kostenVorm = (i: number) => {
    const s = ausgaben.vergleiche[i]?.wert;
    const l = leadsMeta.vergleiche[i]?.wert;
    return s != null && l ? s / l : null;
  };

  return (
    <section id="kurs" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{tk.heading.replace("{month}", monatName)}</h2>
        <span className="text-xs text-neutral-500">{tk.upTo.replace("{d}", bisTxt)}</span>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kachel
          titel={tk.mandates}
          jetzt={num(auftraege.sofar)}
          tempo={auftraege.prognose == null ? "–" : `≈ ${num(auftraege.prognose)}`}
          zielLabel={tk.goal}
          ziel={num(zielA, 1)}
          badge={{ f: fA, text: auftraege.zuFrueh ? tk.tooEarly : fA === "gruen" ? tk.onTrack : fA === "gelb" ? tk.onlyMinimum : tk.offTrack }}
          bars={balken(auftraege, (n) => num(n), auftraege.sofar)}
          fuss={`${tk.yearShort.replace("{v}", num(yA.sofar)).replace("{ziel}", num(yA.zielJahr))} · ${tk.yearPace.replace("{v}", num(yA.prognose))} · ${vj(auftraege, (n) => num(n))}`}
        />
        <Kachel
          titel={tk.leads}
          jetzt={num(leads.sofar)}
          tempo={leads.prognose == null ? "–" : `≈ ${num(leads.prognose)}`}
          zielLabel={tk.usual}
          ziel={num(ueblich(leads))}
          badge={verlauf(leads, ueblich(leads))}
          bars={balken(leads, (n) => num(n), leads.sofar)}
          fuss={`${tk.yearOnly.replace("{v}", num(yL.sofar))} · ${tk.yearPace.replace("{v}", num(yL.prognose))} · ${vj(leads, (n) => num(n))}`}
        />
        <Kachel
          titel={tk.spend}
          jetzt={eur(ausgaben.sofar)}
          tempo={ausgaben.prognose == null ? "–" : `≈ ${eur(ausgaben.prognose)}`}
          klein
          zielLabel={tk.usual}
          ziel={eur(ueblich(ausgaben))}
          badge={ausgaben.zuFrueh ? { f: "grau", text: tk.tooEarly } : { ...verlauf(ausgaben, ueblich(ausgaben)), f: "grau" }}
          bars={balken(ausgaben, eur, ausgaben.sofar)}
          fuss={`${tk.yearOnly.replace("{v}", eur(yS.sofar))} · ${tk.yearPace.replace("{v}", eur(yS.prognose))} · ${vj(ausgaben, eur)}`}
        />
        <Kachel
          titel={tk.costPerInquiry}
          jetzt={eur(kosten)}
          tempo={wenige || kostenPrognose == null ? "–" : `≈ ${eur(kostenPrognose)}`}
          zielLabel={tk.goal}
          ziel={`≤ ${eur(zielK)}`}
          klein
          badge={{
            f: fK,
            text: ausgaben.zuFrueh
              ? tk.tooEarly
              : wenige
                ? tk.fewLeads.replace("{n}", String(leadsMeta.sofar))
                : fK === "gruen"
                  ? t.kennzahlen.ziele.onTarget
                  : fK === "gelb"
                    ? t.kennzahlen.ziele.overTarget
                    : t.kennzahlen.ziele.overLimit.replace("{v}", eur(gelbK)),
          }}
          bars={balken(ausgaben, eur, kosten, kostenVorm)}
          fuss={`${tk.yearOnly.replace("{v}", eur(yLm.sofar ? yS.sofar / yLm.sofar : null))} · ${tk.preliminaryShort} · ${vj(ausgaben, eur, kostenVorm(3))}`}
        />
      </ul>

      <details className="text-xs text-neutral-500">
        <summary className="inline-flex cursor-pointer items-center gap-1">
          <Info className="h-3.5 w-3.5" aria-hidden /> {tk.howCalculated}
        </summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>{tk.explainPace}</li>
          <li>{tk.explainDays.replace("{n}", String(auftraege.vergangen)).replace("{m}", String(auftraege.gesamt))}</li>
          <li>{tk.explainCompare}</li>
          <li>{tk.explainLight}</li>
          <li>{tk.explainCost}</li>
          <li>{tk.explainSource}</li>
          {k.erste.leads && k.erste.leads > `${Number(k.heute.slice(0, 4)) - 1}-01-01` && <li>{tk.noDataBefore.replace("{d}", tagTxt(k.erste.leads))}</li>}
          <li>{tk.note}</li>
        </ul>
      </details>
    </section>
  );
}
