// Anton's review per ad, with feedback (admins only; WICH-7.5, migration 0064; layout Caleb 07.12.2026).
// One card per ad, grouped by round ("mit Verkäufer-Leads" / "ohne"): picture, colour-coded verdict
// (green = keep / more budget / switch on again, yellow = change / too early, red = replace), the figures as tiles,
// what Anton sees in picture and text, his one change, the note on rules – and right below the feedback form.
// A correction becomes a lesson PROPOSAL that an admin confirms on the training tab (Marketing → Anton lernt).
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, CircleAlert, CircleHelp, GraduationCap, ImageOff, Lightbulb, Play, Target, TriangleAlert, Wrench, X } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { fixRules, setFeedback, startFollowUp } from "@/lib/ki-team/antonActions";
import { KartenAnsehen } from "@/components/marketing/KartenAnsehen";
import { VideoAbspielen } from "@/components/marketing/VideoAbspielen";

// categories (Niclas 07.12.2026, 0069/0070) in review order; mit_lead/ohne_lead = runs before that evening
const GRUPPEN = ["suchauftrag", "erstgespraech", "retargeting", "haus", "vertrauen", "personal", "ohne", "mit_lead", "ohne_lead"] as const;
type Gruppe = (typeof GRUPPEN)[number];

type Inhalt = {
  zahlen?: string;
  problem?: string; // WICH-7.9: the problem in the figures, in one sentence
  bild?: string;
  text?: string;
  aenderung?: string;
  wirkung?: string; // what the change should improve
  sicher?: boolean; // false = Anton aims at something he cannot see (page, form, audience) → check first
  hinweis?: string;
  gruppe?: Gruppe;
  aktion?: Aktion | "keine"; // WICH-7.9: what accepting the card starts (Anton's suggestion)
  en?: { zahlen?: string; problem?: string; bild?: string; text?: string; aenderung?: string; wirkung?: string; hinweis?: string };
  runde_zusammenfassung?: string;
  runde_zusammenfassung_en?: string;
  zahlenpruefung?: string[];
  anzeigen_gesamt?: number;
  tage?: number;
  mindestausgaben?: number;
  umfang?: "laufend" | "aktiv" | "alle_90";
  ausgaben?: number;
  verkaeufer_leads?: number;
  kosten_je_verkaeufer_lead?: number | null;
  klickrate_prozent?: number | null;
  impressionen?: number | null;
  link_klicks?: number | null;
  cpm?: number | null;
  kosten_je_klick?: number | null;
  conversions?: number | null;
  kosten_je_conversion?: number | null;
  status?: string;
};
type Punkt = {
  id: string;
  version_nr: number;
  ref: string;
  ad_id: string | null;
  titel: string | null;
  urteil: string | null;
  inhalt: Inhalt;
  bild_pfad: string | null;
  format?: "bild" | "video" | "karussell" | "dynamisch" | null;
  bewertung: "richtig" | "teilweise" | "falsch" | null;
  grund: string | null;
  korrektur: string | null;
  lehre_status: "vorschlag" | "aktiv" | "aus" | null;
  umsetzung_aktion?: Aktion | null; // WICH-7.9 (0094): started from this card
  umsetzung_key?: string | null;
  umsetzung_status?: string | null;
  regeln_key?: string | null; // 0095: "Regeln korrigieren" started from this card
  regeln_status?: string | null;
  greta_an?: boolean;
};

// WICH-7.9 (Caleb 14.12.2026): "Umsetzen" on a card starts the next step at once (0094 anton_punkt_umsetzen)
const AKTIONEN = ["text", "varianten", "seite", "bild", "video", "budget", "pausieren", "einschalten", "umschichten"] as const;
type Aktion = (typeof AKTIONEN)[number];
// older reviews have no action from Anton: derived from his verdict
const AKTION_AUS_URTEIL: Record<string, Aktion | "keine"> = {
  laufen_lassen: "keine", zu_frueh: "keine", mehr_budget: "budget", einschalten: "einschalten", aendern: "text", ersetzen: "varianten",
};

// verdict → colour (Caleb: green = good, yellow = partly, red = bad). Full class names, so Tailwind finds them.
const TONE: Record<string, "gruen" | "gelb" | "rot"> = {
  laufen_lassen: "gruen", mehr_budget: "gruen", einschalten: "gruen",
  aendern: "gelb", zu_frueh: "gelb",
  ersetzen: "rot",
};
const CARD = {
  gruen: "border-l-green-600",
  gelb: "border-l-amber-500",
  rot: "border-l-red-600",
} as const;
const BADGE = {
  gruen: "bg-green-100 text-green-900 dark:bg-green-950/50 dark:text-green-200",
  gelb: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  rot: "bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-200",
} as const;
const DOT = { gruen: "bg-green-600", gelb: "bg-amber-500", rot: "bg-red-600" } as const;

export async function AntonPunkte({ ticketId, ticketKey }: { ticketId: string; ticketKey: string }) {
  const { t, locale } = await getMessages();
  const ta = t.anton;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_punkte_get", { p_ticket: ticketId });
  if (error) return null;
  const all = (data ?? []) as Punkt[];
  if (all.length === 0) return null;
  // the versions themselves: request ("On request: …"), date, and the text to copy
  const { data: vs } = await supabase.from("it_ticket_versions").select("nr, body, request, created_at").eq("ticket_id", ticketId);
  const vinfo = new Map(((vs ?? []) as { nr: number; body: string; request: string | null; created_at: string }[]).map((v) => [v.nr, v]));
  const nrs = [...new Set(all.map((p) => p.version_nr))].sort((a, b) => b - a);
  const newest = nrs[0];
  const en = locale === "en";
  // English when Wich Intern is switched to English (translated by the service); German is binding and the fallback
  const tx = (i: Inhalt, k: "zahlen" | "problem" | "bild" | "text" | "aenderung" | "wirkung" | "hinweis") => (en && i.en?.[k]) || i[k] || "";
  const fmt = (d: string) => new Date(d).toLocaleString(en ? "en-GB" : "de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n?: number | null) => (n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const eur2 = (n?: number | null) => (n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 2 }));
  const num = (n?: number | null, d = 0) => (n == null ? "–" : Number(n).toLocaleString(loc, { maximumFractionDigits: d }));

  const icon = { richtig: Check, teilweise: CircleAlert, falsch: X } as const;
  const picked = {
    richtig: "has-[:checked]:border-green-600 has-[:checked]:bg-green-50 dark:has-[:checked]:bg-green-950/40",
    teilweise: "has-[:checked]:border-amber-500 has-[:checked]:bg-amber-50 dark:has-[:checked]:bg-amber-950/40",
    falsch: "has-[:checked]:border-red-600 has-[:checked]:bg-red-50 dark:has-[:checked]:bg-red-950/40",
  } as const;
  return (
    <section className="card space-y-6 p-4 md:p-5" aria-labelledby="anton-punkte">
      <header className="space-y-2">
        <h2 id="anton-punkte" className="flex items-center gap-2 text-lg font-semibold">
          <GraduationCap className="h-5 w-5 text-brand" aria-hidden /> {ta.feedbackTitle}
        </h2>
        <p className="text-sm text-neutral-600">{ta.feedbackIntro}</p>
        {/* legend */}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
          {(["gruen", "gelb", "rot"] as const).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${DOT[k]}`} aria-hidden /> {ta.legend[k]}
            </li>
          ))}
        </ul>

      </header>

      {nrs.map((nr) => {
        const punkte = all.filter((p) => p.version_nr === nr).sort((a, b) => Number(a.ref.slice(1)) - Number(b.ref.slice(1)));
        const first = punkte[0]?.inhalt ?? {};
        const done = punkte.filter((p) => p.bewertung).length;
        const count = { gruen: 0, gelb: 0, rot: 0 };
        for (const p of punkte) count[TONE[p.urteil ?? ""] ?? "gelb"]++;
        const v = vinfo.get(nr);
        const groups = GRUPPEN
          .map((g) => ({ g, items: punkte.filter((p) => (p.inhalt?.gruppe ?? "mit_lead") === g) }))
          .filter((x) => x.items.length > 0);
        return (
          <details key={nr} open={nr === newest} className="group rounded-lg border border-neutral-200 dark:border-neutral-800">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-3">
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              <b>{ta.versionTitle.replace("{nr}", String(nr))}</b>
              {nr === newest && <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">{ta.newest}</span>}
              {v && <span className="text-xs text-neutral-500">{fmt(v.created_at)}</span>}
              <span className="flex items-center gap-2 text-xs text-neutral-600">
                {(["gruen", "gelb", "rot"] as const).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1">
                    <span className={`h-2 w-2 rounded-full ${DOT[k]}`} aria-hidden /> {count[k]}
                  </span>
                ))}
              </span>
              <span className="text-xs text-neutral-500">
                {ta.feedbackProgress.replace("{done}", String(done)).replace("{all}", String(punkte.length))}
              </span>
              {v?.request && <span className="w-full text-xs text-neutral-600">{ta.onRequest.replace("{text}", v.request)}</span>}
            </summary>
            <div className="space-y-6 border-t border-neutral-200 p-3 dark:border-neutral-800">
              {first.anzeigen_gesamt ? (
                <p className="text-sm text-neutral-700">
                  {ta.scope.replace("{n}", String(punkte.length)).replace("{all}", String(first.anzeigen_gesamt)).replace("{scope}", t.kennzahlen.ads.scopes[first.umfang ?? "alle_90"].label)}
                </p>
              ) : null}
      {groups.map(({ g, items }) => {
                const head = items[0].inhalt ?? {};
                const summary = (en && head.runde_zusammenfassung_en) || head.runde_zusammenfassung;
                return (
                  <div key={g} className="space-y-3">
                    <div className="space-y-1 border-b border-neutral-200 pb-2 dark:border-neutral-800">
                      <h3 className="font-semibold">{ta.groups[g]}</h3>
                      {summary && <p className="text-sm text-neutral-700">{summary}</p>}
                      {(head.zahlenpruefung?.length ?? 0) > 0 && (
                        <p className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                          {ta.numberWarn.replace("{list}", head.zahlenpruefung!.join(", "))}
                        </p>
                      )}
                    </div>
        
                    {items.map((p) => {
                      const tone = TONE[p.urteil ?? ""] ?? "gelb";
                      const i = p.inhalt ?? {};
                      return (
                        <article
                          key={p.id}
                          id={`p-${p.id}`}
                          className={`scroll-mt-20 space-y-4 rounded-lg border border-l-4 border-neutral-200 p-4 dark:border-neutral-800 ${CARD[tone]}`}
                        >
                          <div className="grid gap-4 md:grid-cols-[240px_1fr]">
                            {/* picture */}
                            <div>
                              {p.bild_pfad ? (
                                // eslint-disable-next-line @next/next/no-img-element -- private picture via our own route
                                <img src={`/marketing/anzeigenbild/${p.bild_pfad}`} alt={p.titel ?? ""} loading="lazy" className="w-full rounded-md border border-neutral-200 dark:border-neutral-800" />
                              ) : (
                                <div className="flex aspect-square items-center justify-center rounded-md border border-dashed border-neutral-300 text-neutral-400">
                                  <ImageOff className="h-6 w-6" aria-label={t.kennzahlen.ads.noPicture} />
                                </div>
                              )}
                              {p.format === "karussell" && p.ad_id && (
                                <div className="mt-2">
                                  <KartenAnsehen adId={p.ad_id} label={t.kennzahlen.ads.cards.showAll} close={t.kennzahlen.ads.cards.close} card={t.kennzahlen.ads.cards.card} empty={t.kennzahlen.ads.cards.empty} />
                                </div>
                              )}
                              {p.format === "video" && p.ad_id && (
                                <div className="mt-2 space-y-1">
                                  <p className="text-xs text-neutral-500">{t.kennzahlen.ads.video.cover}</p>
                                  <VideoAbspielen adId={p.ad_id} label={t.kennzahlen.ads.video.play} close={t.kennzahlen.ads.video.close} note={t.kennzahlen.ads.video.note} noteFallback={t.kennzahlen.ads.video.noteFallback} />
                                </div>
                              )}
                            </div>
        
                            {/* review */}
                            <div className="min-w-0 space-y-3 text-sm">
                              <div className="space-y-1">
                                <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${BADGE[tone]}`}>
                                  {ta.verdicts[p.urteil as keyof typeof ta.verdicts] ?? p.urteil}
                                </span>
                                <p className="font-semibold">{p.ref} – {p.titel}</p>
                                {i.status && i.status !== "ACTIVE" && <p className="text-xs text-neutral-500">{ta.status.replace("{s}", i.status)}</p>}
                              </div>
        
                              {/* figures as tiles */}
                              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {/* the tiles show the measure of the ad's category (seller leads, traffic, impressions, applications) */}
                                {(i.gruppe === "retargeting" || i.gruppe === "haus"
                                  ? [
                                      [ta.stats.spend, eur(i.ausgaben)],
                                      [ta.stats.clicks, num(i.link_klicks)],
                                      [ta.stats.cpc, eur2(i.kosten_je_klick)],
                                      [ta.stats.cpm, eur2(i.cpm)],
                                    ]
                                  : i.gruppe === "vertrauen"
                                    ? [
                                        [ta.stats.spend, eur(i.ausgaben)],
                                        [ta.stats.impressions, num(i.impressionen)],
                                        [ta.stats.cpm, eur2(i.cpm)],
                                        [ta.stats.ctr, i.klickrate_prozent == null ? "–" : `${num(i.klickrate_prozent, 2)} %`],
                                      ]
                                    : i.gruppe === "personal" // employer & growth (0093): like trust, applications as extra
                                      ? [
                                          [ta.stats.spend, eur(i.ausgaben)],
                                          [ta.stats.impressions, num(i.impressionen)],
                                          [ta.stats.cpm, eur2(i.cpm)],
                                          [ta.stats.conversions, num(i.conversions)],
                                        ]
                                      : [
                                          [ta.stats.spend, eur(i.ausgaben)],
                                          [ta.stats.leads, num(i.verkaeufer_leads)],
                                          [ta.stats.cost, eur(i.kosten_je_verkaeufer_lead)],
                                          [ta.stats.ctr, i.klickrate_prozent == null ? "–" : `${num(i.klickrate_prozent, 2)} %`],
                                        ]
                                ).map(([label, value]) => (
                                  <div key={label} className="rounded-md bg-neutral-50 p-2 dark:bg-neutral-900">
                                    <dt className="text-xs text-neutral-500">{label}</dt>
                                    <dd className="font-semibold tabular-nums">{value}</dd>
                                  </div>
                                ))}
                              </dl>
        
                              {tx(i, "problem").trim() && tx(i, "problem").trim().toLowerCase() !== "kein problem" && (
                                <p className="flex items-start gap-2 font-medium">
                                  <Target className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
                                  <span><b>{ta.fields.problem}:</b> {tx(i, "problem")}</span>
                                </p>
                              )}
                              {tx(i, "bild") && <p><b>{ta.fields.bild}:</b> {tx(i, "bild")}</p>}
                              {tx(i, "text") && <p><b>{ta.fields.text}:</b> {tx(i, "text")}</p>}
                              {tx(i, "aenderung") && (
                                <p className="flex items-start gap-2 rounded-md bg-sky-50 p-2 text-sky-950 dark:bg-sky-950/40 dark:text-sky-100">
                                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                                  <span>
                                    <b>{ta.fields.aenderung}:</b> {tx(i, "aenderung")}
                                    {i.sicher === false && (
                                      <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">
                                        <CircleHelp className="h-3 w-3" aria-hidden /> {ta.fields.guess}
                                      </span>
                                    )}
                                    {tx(i, "wirkung").trim() && (
                                      <span className="mt-1 block text-xs">
                                        <b>{ta.fields.wirkung}:</b> {tx(i, "wirkung")}
                                      </span>
                                    )}
                                  </span>
                                </p>
                              )}
                              {tx(i, "hinweis").trim() && (
                                <p className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                                  <span className="flex-1">
                                    <b>{ta.fields.hinweis}:</b> {tx(i, "hinweis")}
                                    {/* 0095: a second step, only for the rule violations */}
                                    {p.regeln_key ? (
                                      <span className="mt-1 flex items-center gap-1 text-xs">
                                        <Check className="h-3.5 w-3.5" aria-hidden /> {ta.act.rulesStarted}
                                        <Link href={`/tickets/${p.regeln_key}`} className="font-medium text-brand hover:underline">{p.regeln_key}</Link>
                                        {p.regeln_status === "erledigt" && <span>· {ta.act.done}</span>}
                                      </span>
                                    ) : (
                                      <form action={fixRules} className="mt-2">
                                        <input type="hidden" name="punkt" value={p.id} />
                                        <input type="hidden" name="back" value={`/tickets/${ticketKey}`} />
                                        <button type="submit" className="btn btn-secondary text-xs">
                                          <Wrench className="h-3.5 w-3.5" aria-hidden /> {ta.act.rules}
                                        </button>
                                      </form>
                                    )}
                                  </span>
                                </p>
                              )}
                            </div>
                          </div>
        
                          {/* WICH-7.9: accept → the next step starts at once (agent task or a ticket for a person) */}
                          {(() => {
                            if (p.umsetzung_key && p.umsetzung_aktion) {
                              return (
                                <p className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-2 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
                                  <Check className="h-4 w-4" aria-hidden />
                                  {ta.act.started.replace("{a}", ta.act.options[p.umsetzung_aktion])}
                                  <Link href={`/tickets/${p.umsetzung_key}`} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                                    {p.umsetzung_key} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                                  </Link>
                                  {p.umsetzung_status === "erledigt" && <span className="text-xs">· {ta.act.done}</span>}
                                </p>
                              );
                            }
                            const change = (i.aenderung ?? "").trim();
                            if (!change || change.toLowerCase() === "keine") return null;
                            const suggested = i.aktion ?? AKTION_AUS_URTEIL[p.urteil ?? ""] ?? "keine";
                            const target = (a: Aktion) =>
                              a === "text" || a === "varianten" || a === "seite" ? ta.act.toTheo : a === "bild" && p.greta_an ? ta.act.toGreta : ta.act.toPerson;
                            return (
                              <form action={startFollowUp} className="space-y-2 rounded-md border border-sky-200 p-3 dark:border-sky-900">
                                <input type="hidden" name="punkt" value={p.id} />
                                <input type="hidden" name="back" value={`/tickets/${ticketKey}`} />
                                <p className="text-xs font-medium text-neutral-600">{ta.act.title}</p>
                                <div className="flex flex-wrap items-center gap-2">
                                  <select name="aktion" defaultValue={suggested === "keine" ? "" : suggested} required className="field">
                                    <option value="" disabled>{ta.act.choose}</option>
                                    {AKTIONEN.map((a) => (
                                      <option key={a} value={a}>
                                        {ta.act.options[a]} → {target(a)}
                                      </option>
                                    ))}
                                  </select>
                                  <button type="submit" className="btn btn-primary">
                                    <Play className="h-4 w-4" aria-hidden /> {ta.act.start}
                                  </button>
                                </div>
                                <p className="text-xs text-neutral-500">{ta.act.hint}</p>
                              </form>
                            );
                          })()}

                          {/* feedback right below the review */}
                          <form action={setFeedback} className="space-y-2 rounded-md bg-neutral-50 p-3 dark:bg-neutral-900">
                            <input type="hidden" name="punkt" value={p.id} />
                            <input type="hidden" name="back" value={`/tickets/${ticketKey}`} />
                            <fieldset className="flex flex-wrap items-center gap-2">
                              <legend className="mb-1 text-xs font-medium text-neutral-600">{ta.question}</legend>
                              {(["richtig", "teilweise", "falsch"] as const).map((b) => {
                                const Icon = icon[b];
                                return (
                                  <label key={b} className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-neutral-300 px-3 py-1 text-sm has-[:checked]:font-semibold dark:border-neutral-700 ${picked[b]}`}>
                                    <input type="radio" name="bewertung" value={b} defaultChecked={p.bewertung === b} required className="sr-only" />
                                    <Icon className="h-4 w-4" aria-hidden /> {ta.ratings[b]}
                                  </label>
                                );
                              })}
                            </fieldset>
                            <div className="grid gap-2 md:grid-cols-2">
                              <label className="block text-xs text-neutral-600">
                                {ta.reason}
                                <textarea name="grund" defaultValue={p.grund ?? ""} rows={2} maxLength={2000} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm dark:border-neutral-700 dark:bg-neutral-950" />
                              </label>
                              <label className="block text-xs text-neutral-600">
                                {ta.correction}
                                <textarea name="korrektur" defaultValue={p.korrektur ?? ""} rows={2} maxLength={2000} placeholder={ta.correctionHint} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm dark:border-neutral-700 dark:bg-neutral-950" />
                              </label>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              <button type="submit" className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
                                {p.bewertung ? ta.saveAgain : ta.save}
                              </button>
                              {p.bewertung && <span className="text-xs text-neutral-600">{ta.yours.replace("{r}", ta.ratings[p.bewertung])}</span>}
                              {p.lehre_status && <span className="text-xs text-neutral-500">· {ta.lessonState[p.lehre_status]}</span>}
                            </div>
                          </form>
                        </article>
                      );
                    })}
                  </div>
                );
              })}
              {v?.body && (
                <details className="text-sm text-neutral-700">
                  <summary className="cursor-pointer text-xs text-neutral-500">{ta.asText}</summary>
                  <p className="mt-2 whitespace-pre-wrap">{v.body}</p>
                </details>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
