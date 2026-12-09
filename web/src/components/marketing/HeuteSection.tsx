// Marketing "Heute" (WICH-7.8) after Niclas's Fassung 6, page "Heute": what needs me today.
// Order as in the prototype: greeting + "done today" ring, red alerts, "If you do only one thing today",
// time choice (10 / 30 / 60 minutes), my tasks (biggest impact first), start something new, top 2 suggestions,
// the situation (3 tiles), running without me, and (admins) impact and minutes per kind of task.
// Data: lib/marketing/heute.ts (real tickets and suggestions), kennzahlen_ueberblick (0071/0072), marketing_hebel (0080).
import Link from "next/link";
import { Bot, ChevronRight, CircleCheck, DatabaseZap, Pencil, Play, Plus, RotateCcw, Target } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { HoverZonen } from "@/components/ui/HoverZonen";
import { VorschlaegeSection } from "@/components/marketing/VorschlaegeSection";
import { kw, type UeberblickAntwort } from "@/components/marketing/ZieleUeberblick";
import { AMPEL_BADGE, AMPEL_BAR, ampelZiel } from "@/lib/marketing/ampel";
import { monatsWert, zielInfo } from "@/lib/marketing/ziele";
import { kursAmpel, monatsAnfang, monatsKurs, type KursDaten } from "@/lib/marketing/kurs";
import { HEUTE_ARTEN, heuteDatum, ladeHeute, passend, type HeuteAufgabe, type HeuteArt } from "@/lib/marketing/heute";
import { resetHebel, setHebel } from "@/lib/marketing/hebelActions";
import { startVorschlag } from "@/lib/marketing/vorschlagActions";

export const ZEITEN = [10, 30, 60] as const;
const MINUTEN = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60];

// colour of the small tag in front of each task (explicit classes for Tailwind)
const TAG: Record<HeuteArt, string> = {
  antwort: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  freigabe: "bg-violet-100 text-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  bericht: "bg-violet-100 text-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  entscheidung: "bg-violet-100 text-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  umsetzen: "bg-green-100 text-green-900 dark:bg-green-950/50 dark:text-green-200",
  aufgabe: "bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
  zuordnen: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
  luecke: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
};
const BAR_H = ["h-1.5", "h-2.5", "h-3.5"];

export async function HeuteSection({ zeit, viewerId, viewerName, isAdmin }: { zeit: number | null; viewerId: string; viewerName: string; isAdmin: boolean }) {
  const { t, locale } = await getMessages();
  const th = t.marketing_heute;
  const tz = t.kennzahlen.ziele;
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const supabase = await createClient();
  const [h, { data: ue }, { data: kd }] = await Promise.all([
    ladeHeute({ viewerId, t, locale }),
    supabase.rpc("kennzahlen_ueberblick"),
    supabase.rpc("kennzahlen_kurs"), // WICH-21: running month on track?
  ]);

  const alle = h.aufgaben;
  const liste = zeit ? passend(alle, zeit) : alle;
  const m = alle.length;
  const sum = (l: HeuteAufgabe[]) => l.reduce((s, x) => s + x.minuten, 0);
  const heute = heuteDatum();
  const now = new Date();
  const stunde = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(now));
  const gruss = stunde < 11 ? th.greeting.morning : stunde < 18 ? th.greeting.day : th.greeting.evening;
  const vorname = viewerName.split(/[\s@]/)[0] || viewerName;
  const ges = h.erledigtHeute + m;
  const anteil = ges ? h.erledigtHeute / ges : 0;
  const U = 2 * Math.PI * 26;
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "Europe/Berlin" });
  const minT = (n: number) => th.aboutMin.replace("{n}", String(n));

  const hebelTag = (st: number, kurz = false) => (
    <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400">
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <i key={i} className={`w-1 rounded-sm ${BAR_H[i - 1]} ${i <= st ? "bg-brand" : "bg-neutral-300 dark:bg-neutral-700"}`} />
        ))}
      </span>
      {kurz ? th.levels[String(st) as "1" | "2" | "3"] : th.impact.replace("{s}", th.levels[String(st) as "1" | "2" | "3"])}
    </span>
  );
  const due = (x: HeuteAufgabe) =>
    x.faellig ? (
      x.faellig < heute ? (
        <span className="font-medium text-red-700 dark:text-red-400">{th.overdue}</span>
      ) : x.faellig === heute ? (
        <span className="font-medium text-amber-700 dark:text-amber-400">{th.dueToday}</span>
      ) : (
        <span>{th.due.replace("{d}", day(x.faellig))}</span>
      )
    ) : x.seit ? (
      <span>{th.waitingSince.replace("{d}", day(x.seit))}</span>
    ) : null;
  const tag = (art: HeuteArt) => <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${TAG[art]}`}>{th.arten[art].kurz}</span>;

  // Die Lage: seller leads last full week, mandates this month, cost per mandate (same numbers as the KPI overview)
  const a = ue as UeberblickAntwort | null;
  const lage = (() => {
    if (!a) return null;
    const w = a.wochen.map((x) => Number(x.leads));
    const voll = w.slice(0, -1); // the running week is not over yet
    const last = voll[voll.length - 1] ?? 0;
    const prev = voll[voll.length - 2] ?? 0;
    const lastWeek = a.wochen[a.wochen.length - 2]?.woche;
    const spark = voll.slice(-12);
    // hover/tap labels for the sparkline: "week 49: 6"
    const sparkWochen = a.wochen.slice(0, -1).slice(-12);
    const tips = spark.map((x, n) => th.weekTip.replace("{w}", String(kw(sparkWochen[n]?.woche ?? ""))).replace("{n}", String(x)));
    const max = Math.max(1, ...spark);
    const pts = spark.map((x, n) => `${((n / Math.max(1, spark.length - 1)) * 100).toFixed(1)},${(28 - (x / max) * 24).toFixed(1)}`).join(" ");
    // last completed month against the target (Niclas 09.12.: minimum fixed, target = average of three months)
    const letzter = a.monate?.[a.monate.length - 1];
    const minA = Number(a.ziele.auftraege_monat?.minimum ?? a.ziele.auftraege_monat?.wert ?? 0);
    const zielA = zielInfo("auftraege_monat", minA, a.monate ?? [], true).ziel;
    const istA = monatsWert("auftraege_monat", letzter) ?? 0;
    const minK = Number(a.ziele.kosten_lead?.minimum ?? a.ziele.kosten_lead?.wert ?? 0);
    const gelbK = a.ziele.kosten_lead?.gelb_bis != null ? Number(a.ziele.kosten_lead.gelb_bis) : null;
    const zielK = zielInfo("kosten_lead", minK, a.monate ?? [], false).ziel;
    const istK = monatsWert("kosten_lead", letzter);
    return {
      last, prev, kwNr: lastWeek ? kw(lastWeek) : null, pts, tips,
      zielA: Math.round(zielA * 10) / 10, istA, fa: ampelZiel(istA, minA, zielA, true),
      zielK, istK, fk: ampelZiel(istK, minK, zielK, false, gelbK), gelbK,
    };
  })();
  const eur = (n: number | null) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const ampelText = (f: string, hoch: boolean) =>
    f === "gruen" ? tz.onTarget : f === "gelb" ? (hoch ? tz.aboveMinimum : tz.overTarget) : f === "grau" ? tz.noData : hoch ? tz.belowMinimum : tz.overLimit.replace("{v}", eur(lage?.gelbK ?? null));
  // the mandates tile shows the last full month (same as the KPI overview), so name that month
  const monat = a ? new Date(a.monat).toLocaleDateString(loc, { month: "long", timeZone: "UTC" }) : "";
  // WICH-21: mandates in the running month against the target (forecast by working days)
  const kurs = (() => {
    if (!kd || !lage || !a) return null;
    const k = kd as KursDaten;
    const minA = Number(a.ziele.auftraege_monat?.minimum ?? a.ziele.auftraege_monat?.wert ?? 0);
    const mk = monatsKurs(k, "auftraege", true, lage.zielA);
    return {
      k: mk,
      f: mk.zuFrueh ? ("grau" as const) : kursAmpel(mk, lage.zielA, minA),
      monat: new Date(`${monatsAnfang(k.heute)}T12:00:00Z`).toLocaleDateString(loc, { month: "long", timeZone: "UTC" }),
    };
  })();

  const eins = liste[0];
  return (
    <div className="space-y-6">
      {h.fehler && <Alert kind="error">{t.kennzahlen.loadError} ({h.fehler})</Alert>}

      {/* greeting and "done today" */}
      <section className="card flex items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-sm text-neutral-500">{now.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" })}</p>
          <h2 className="text-2xl font-bold">{gruss}, {vorname}.</h2>
          <p className="mt-1 text-neutral-700 dark:text-neutral-300">
            {m === 0 ? th.nothing : `${m === 1 ? th.needs1 : th.needsN.replace("{n}", String(m))} ${th.about.replace("{min}", String(sum(alle)))}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-center" title={th.doneToday}>
          <div className="relative h-16 w-16">
            <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
              <circle cx="32" cy="32" r="26" fill="none" strokeWidth="6" className="stroke-neutral-200 dark:stroke-neutral-800" />
              {anteil > 0 && (
                <circle cx="32" cy="32" r="26" fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-brand" strokeDasharray={U.toFixed(1)} strokeDashoffset={(U * (1 - anteil)).toFixed(1)} />
              )}
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums">
              {h.erledigtHeute}
              <span className="text-xs font-normal text-neutral-500">/{ges}</span>
            </span>
          </div>
          <span className="mt-1 text-xs text-neutral-500">{th.doneToday}</span>
        </div>
      </section>

      {/* red alerts stay on top, whatever their impact */}
      {h.warnungen.length > 0 && (
        <ul className="space-y-2" aria-label={th.urgent}>
          {h.warnungen.map((x) => (
            <li key={x.id} className="card flex flex-wrap items-start gap-3 border-l-4 border-l-red-500 p-4">
              <DatabaseZap className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold">{x.titel}</p>
                <p className="text-sm text-neutral-700 dark:text-neutral-300">{x.satz}</p>
                <p className="flex flex-wrap items-center gap-3">{hebelTag(x.stufe)}<span className="text-xs text-neutral-500">{minT(x.minuten)}</span></p>
              </div>
              <form action={startVorschlag}>
                <input type="hidden" name="id" value={x.id} />
                <input type="hidden" name="zurueck" value="heute" />
                <button className="btn btn-primary py-1.5 text-sm">{t.kennzahlen.vorschlaege.rules.luecke.knopf}</button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {/* if you do only one thing today */}
      {eins && (
        <section className="card space-y-2 border-2 border-brand/40 p-5">
          <p className="flex items-center gap-1.5 text-sm font-medium text-brand">
            <Target className="h-4 w-4" aria-hidden /> {zeit ? th.firstIn.replace("{n}", String(zeit)) : th.oneThing}
          </p>
          <p className="text-xl font-bold">{eins.titel}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
            {hebelTag(eins.stufe)}
            <span>{minT(eins.minuten)}</span>
            {tag(eins.art)}
            {due(eins)}
          </p>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">{eins.satz}</p>
          <Link href={eins.href} className="btn btn-primary inline-flex px-5 py-2.5 text-base">
            <Play className="h-5 w-5" aria-hidden /> {th.startNow}
          </Link>
          <p className="text-xs text-neutral-500">{th.arten[eins.art].danach}</p>
        </section>
      )}

      {/* time choice */}
      {m > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-neutral-600">{th.iHave}</span>
            {ZEITEN.map((n) => (
              <Link
                key={n}
                href={`/marketing?tab=heute&zeit=${n}`}
                aria-current={zeit === n ? "true" : undefined}
                className={`rounded-full border px-3 py-1 ${zeit === n ? "border-brand bg-brand text-white" : "border-neutral-300 hover:border-brand"}`}
              >
                {th.minChip.replace("{n}", String(n))}
              </Link>
            ))}
            {zeit && (
              <Link href="/marketing?tab=heute" className="rounded-full border border-neutral-300 px-3 py-1 hover:border-brand">
                {th.showAll}
              </Link>
            )}
          </div>
          {zeit && (
            <p className="text-sm text-neutral-600">
              {liste.length === 0
                ? th.fitNone.replace("{zeit}", String(zeit)).replace("{min}", String(Math.min(...alle.map((x) => x.minuten))))
                : (liste.length === 1 ? th.fit1 : th.fit).replace("{zeit}", String(zeit)).replace("{k}", String(liste.length)).replace("{m}", String(m)).replace("{min}", String(sum(liste)))}
            </p>
          )}
        </div>
      )}

      {/* my tasks */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">
          {th.yourTasks} <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-sm text-white">{liste.length}</span>
        </h2>
        {liste.length > 0 ? (
          <>
            <p className="text-xs text-neutral-500">{th.order}</p>
            <ul className="card divide-y divide-neutral-100 p-0 dark:divide-neutral-800">
              {liste.map((x) => (
                <li key={x.id}>
                  <Link href={x.href} className="flex items-center gap-3 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-900">
                    {tag(x.art)}
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{x.titel}</b>
                      <small className="block truncate text-neutral-600">{x.satz}</small>
                    </span>
                    <span className="hidden shrink-0 flex-col items-end gap-0.5 text-xs text-neutral-500 sm:flex">
                      {hebelTag(x.stufe, true)}
                      <span>
                        {due(x)}
                        {due(x) ? " · " : ""}
                        {th.minShort.replace("{n}", String(x.minuten))}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : m === 0 ? (
          <p className="card flex items-center gap-2 p-4 text-sm text-neutral-600">
            <CircleCheck className="h-4 w-4 text-green-600" aria-hidden /> {th.allDone}
          </p>
        ) : null}
      </section>

      {/* start something new */}
      <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-semibold">{th.startNew}</h2>
          <p className="text-sm text-neutral-600">{th.startNewText}</p>
        </div>
        <Link href="/ki-team#marketing" className="btn btn-secondary">
          <Plus className="h-4 w-4" aria-hidden /> {th.startNewButton}
        </Link>
      </section>

      {/* top 2 suggestions from the numbers */}
      {isAdmin && <VorschlaegeSection heute limit={2} />}

      {/* the situation */}
      {isAdmin && lage && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{th.situation}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Link href="/marketing?tab=kennzahlen#ueberblick" className="card space-y-1 p-4 hover:border-brand">
              <p className="text-sm text-neutral-600">{th.leadsWeek.replace("{n}", String(lage.kwNr ?? "–"))}</p>
              <p className="text-3xl font-bold tabular-nums">{lage.last}</p>
              <div className="relative">
                <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
                  <polyline points={lage.pts} fill="none" strokeWidth="2" className="stroke-brand" vectorEffect="non-scaling-stroke" />
                </svg>
                <HoverZonen tips={lage.tips} fokus={false} />
              </div>
              <p className="text-xs text-neutral-500">{th.prevWeek.replace("{n}", String(lage.prev))}</p>
            </Link>
            {kurs ? (
              // WICH-21: running month – so far, forecast, on track (falls back to the last full month without data)
              <Link href="/marketing?tab=kennzahlen#kurs" className="card space-y-1 p-4 hover:border-brand">
                <p className="text-sm text-neutral-600">{th.mandatesMonth.replace("{month}", kurs.monat)}</p>
                <p className="text-3xl font-bold tabular-nums">
                  {kurs.k.sofar} <span className="text-base font-normal text-neutral-500">{th.of} {lage.zielA.toLocaleString(loc, { maximumFractionDigits: 1 })}</span>
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                  <div className={`h-full ${AMPEL_BAR[kurs.f]}`} style={{ width: `${Math.max(4, Math.min(100, lage.zielA ? ((kurs.k.prognose ?? kurs.k.sofar) / lage.zielA) * 100 : 0)).toFixed(0)}%` }} />
                </div>
                <p className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${AMPEL_BADGE[kurs.f]}`}>
                    {kurs.k.zuFrueh ? t.kennzahlen.kurs.tooEarly : kurs.f === "gruen" ? t.kennzahlen.kurs.onTrack : kurs.f === "gelb" ? t.kennzahlen.kurs.onlyMinimum : t.kennzahlen.kurs.offTrack}
                  </span>
                  {kurs.k.prognose != null && th.forecastShort.replace("{v}", String(Math.round(kurs.k.prognose)))}
                </p>
              </Link>
            ) : (
              <Link href="/marketing?tab=kennzahlen#ueberblick" className="card space-y-1 p-4 hover:border-brand">
                <p className="text-sm text-neutral-600">{th.mandatesMonth.replace("{month}", monat)}</p>
                <p className="text-3xl font-bold tabular-nums">
                  {lage.istA} <span className="text-base font-normal text-neutral-500">{th.of} {lage.zielA.toLocaleString(loc, { maximumFractionDigits: 1 })}</span>
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                  <div className={`h-full ${AMPEL_BAR[lage.fa]}`} style={{ width: `${Math.max(4, Math.min(100, lage.zielA ? (lage.istA / lage.zielA) * 100 : 0)).toFixed(0)}%` }} />
                </div>
                <p className="text-xs"><span className={`rounded-full px-2 py-0.5 font-medium ${AMPEL_BADGE[lage.fa]}`}>{ampelText(lage.fa, true)}</span></p>
              </Link>
            )}
            <Link href="/marketing?tab=kennzahlen#ueberblick" className="card space-y-1 p-4 hover:border-brand">
              <p className="text-sm text-neutral-600">{tz.names.kosten_lead}</p>
              <p className="text-3xl font-bold tabular-nums">{eur(lage.istK)}</p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                <div className={`h-full ${AMPEL_BAR[lage.fk]}`} style={{ width: `${Math.max(4, Math.min(100, lage.istK ? (lage.zielK / lage.istK) * 100 : 0)).toFixed(0)}%` }} />
              </div>
              <p className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                <span className={`rounded-full px-2 py-0.5 font-medium ${AMPEL_BADGE[lage.fk]}`}>{ampelText(lage.fk, false)}</span>
                {tz.targetValue.replace("{v}", eur(lage.zielK))}
              </p>
            </Link>
          </div>
        </section>
      )}

      {/* running without me */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{th.running}</h2>
        <Link href="/marketing?tab=team" className="card flex items-center gap-3 p-4 hover:border-brand">
          <Bot className="h-6 w-6 shrink-0 text-violet-700" aria-hidden />
          <span className="min-w-0 flex-1">
            <b className="block">
              {h.laeuft.ki === 0
                ? `${th.runningNone}${h.laeuft.kollegen === 0 ? "" : ` ${h.laeuft.kollegen === 1 ? th.colleaguesAlone1 : th.colleaguesAlone.replace("{n}", String(h.laeuft.kollegen))}`}`
                : `${h.laeuft.ki === 1 ? th.runningAi1 : th.runningAi.replace("{n}", String(h.laeuft.ki))}${h.laeuft.kollegen === 0 ? "." : h.laeuft.kollegen === 1 ? `${th.colleagues1}.` : `${th.colleagues.replace("{n}", String(h.laeuft.kollegen))}.`}`}
            </b>
            <small className="block text-neutral-600">
              {h.laeuft.agenten.length > 0 && `${h.laeuft.agenten.join(", ")} · `}
              {th.called}
            </small>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
        </Link>
      </section>

      {/* impact and minutes per kind of task (admins) */}
      {isAdmin && (
        <details id="hebel" className="card scroll-mt-20 p-0">
          <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-medium">
            <Pencil className="h-4 w-4" aria-hidden /> {th.hebel.heading}
          </summary>
          <div className="space-y-3 border-t border-neutral-200 p-3 dark:border-neutral-800">
            <p className="text-sm text-neutral-600">{th.hebel.intro}</p>
            <form action={setHebel} className="space-y-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-neutral-500">
                    <th className="py-1 pr-2 font-medium">{th.hebel.colKind}</th>
                    <th className="py-1 pr-2 font-medium">{th.hebel.colImpact}</th>
                    <th className="py-1 pr-2 font-medium">{th.hebel.colMin}</th>
                    <th className="hidden py-1 font-medium sm:table-cell">{th.hebel.colProposal}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {[...HEUTE_ARTEN]
                    .filter((art) => h.hebel[art])
                    .sort((x, y) => h.hebel[x].sort - h.hebel[y].sort)
                    .map((art) => (
                      <tr key={art}>
                        <td className="py-1.5 pr-2">{th.arten[art].name}</td>
                        <td className="py-1.5 pr-2">
                          <select name={`stufe_${art}`} defaultValue={h.hebel[art].stufe} className="field py-1">
                            {[3, 2, 1].map((s) => (
                              <option key={s} value={s}>{th.levels[String(s) as "1" | "2" | "3"]}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 pr-2">
                          <select name={`min_${art}`} defaultValue={h.hebel[art].minuten} className="field py-1">
                            {MINUTEN.map((n) => (
                              <option key={n} value={n}>{th.minShort.replace("{n}", String(n))}</option>
                            ))}
                          </select>
                        </td>
                        <td className="hidden py-1.5 text-xs text-neutral-500 sm:table-cell">
                          {th.levels[String(h.hebel[art].vs) as "1" | "2" | "3"]}, {th.minShort.replace("{n}", String(h.hebel[art].vm))}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <button className="btn btn-primary py-1.5 text-sm">{th.hebel.save}</button>
            </form>
            <form action={resetHebel}>
              <button className="inline-flex items-center gap-1 text-sm text-neutral-600 underline decoration-dotted underline-offset-2 hover:text-neutral-900">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {th.hebel.reset}
              </button>
            </form>
          </div>
        </details>
      )}
    </div>
  );
}
