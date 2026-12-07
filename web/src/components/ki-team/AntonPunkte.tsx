// Anton's review per ad, with feedback (admins only; WICH-7.5, migration 0064; layout Caleb 07.12.2026).
// One card per ad, grouped by round ("mit Verkäufer-Leads" / "ohne"): picture, colour-coded verdict
// (green = keep / more budget / switch on again, yellow = change / too early, red = replace), the figures as tiles,
// what Anton sees in picture and text, his one change, the note on rules – and right below the feedback form.
// A correction becomes a lesson PROPOSAL that an admin confirms on the training tab (Marketing → Anton lernt).
import { Check, CircleAlert, GraduationCap, ImageOff, Lightbulb, TriangleAlert, X } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { setFeedback } from "@/lib/ki-team/antonActions";

type Inhalt = {
  zahlen?: string;
  bild?: string;
  text?: string;
  aenderung?: string;
  hinweis?: string;
  gruppe?: "mit_lead" | "ohne_lead";
  runde_zusammenfassung?: string;
  zahlenpruefung?: string[];
  anzeigen_gesamt?: number;
  tage?: number;
  mindestausgaben?: number;
  ausgaben?: number;
  verkaeufer_leads?: number;
  kosten_je_verkaeufer_lead?: number | null;
  klickrate_prozent?: number | null;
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
  bewertung: "richtig" | "teilweise" | "falsch" | null;
  grund: string | null;
  korrektur: string | null;
  lehre_status: "vorschlag" | "aktiv" | "aus" | null;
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
  const newest = Math.max(...all.map((p) => p.version_nr));
  const punkte = all.filter((p) => p.version_nr === newest).sort((a, b) => Number(a.ref.slice(1)) - Number(b.ref.slice(1)));
  const done = punkte.filter((p) => p.bewertung).length;
  const first = punkte[0]?.inhalt ?? {};

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n?: number | null) => (n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const num = (n?: number | null, d = 0) => (n == null ? "–" : Number(n).toLocaleString(loc, { maximumFractionDigits: d }));

  const icon = { richtig: Check, teilweise: CircleAlert, falsch: X } as const;
  const picked = {
    richtig: "has-[:checked]:border-green-600 has-[:checked]:bg-green-50 dark:has-[:checked]:bg-green-950/40",
    teilweise: "has-[:checked]:border-amber-500 has-[:checked]:bg-amber-50 dark:has-[:checked]:bg-amber-950/40",
    falsch: "has-[:checked]:border-red-600 has-[:checked]:bg-red-50 dark:has-[:checked]:bg-red-950/40",
  } as const;
  const groups = (["mit_lead", "ohne_lead"] as const)
    .map((g) => ({ g, items: punkte.filter((p) => (p.inhalt?.gruppe ?? "mit_lead") === g) }))
    .filter((x) => x.items.length > 0);

  return (
    <section className="card space-y-6 p-4 md:p-5" aria-labelledby="anton-punkte">
      <header className="space-y-2">
        <h2 id="anton-punkte" className="flex items-center gap-2 text-lg font-semibold">
          <GraduationCap className="h-5 w-5 text-brand" aria-hidden /> {ta.feedbackTitle}
        </h2>
        {first.anzeigen_gesamt ? (
          <p className="text-sm text-neutral-700">
            {ta.scope
              .replace("{n}", String(punkte.length)).replace("{all}", String(first.anzeigen_gesamt))
              .replace("{days}", String(first.tage ?? 90)).replace("{min}", eur(first.mindestausgaben ?? 20))}
          </p>
        ) : null}
        <p className="text-sm text-neutral-600">{ta.feedbackIntro}</p>
        {/* legend */}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
          {(["gruen", "gelb", "rot"] as const).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${DOT[k]}`} aria-hidden /> {ta.legend[k]}
            </li>
          ))}
        </ul>
        <p className="text-xs font-medium text-neutral-500">
          {ta.feedbackProgress.replace("{done}", String(done)).replace("{all}", String(punkte.length)).replace("{nr}", String(newest))}
        </p>
      </header>

      {groups.map(({ g, items }) => {
        const head = items[0].inhalt ?? {};
        return (
          <div key={g} className="space-y-3">
            <div className="space-y-1 border-b border-neutral-200 pb-2 dark:border-neutral-800">
              <h3 className="font-semibold">{ta.groups[g]}</h3>
              {head.runde_zusammenfassung && <p className="text-sm text-neutral-700">{head.runde_zusammenfassung}</p>}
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
                        {[
                          [ta.stats.spend, eur(i.ausgaben)],
                          [ta.stats.leads, num(i.verkaeufer_leads)],
                          [ta.stats.cost, eur(i.kosten_je_verkaeufer_lead)],
                          [ta.stats.ctr, i.klickrate_prozent == null ? "–" : `${num(i.klickrate_prozent, 2)} %`],
                        ].map(([label, value]) => (
                          <div key={label} className="rounded-md bg-neutral-50 p-2 dark:bg-neutral-900">
                            <dt className="text-xs text-neutral-500">{label}</dt>
                            <dd className="font-semibold tabular-nums">{value}</dd>
                          </div>
                        ))}
                      </dl>

                      {i.bild && <p><b>{ta.fields.bild}:</b> {i.bild}</p>}
                      {i.text && <p><b>{ta.fields.text}:</b> {i.text}</p>}
                      {i.aenderung && (
                        <p className="flex items-start gap-2 rounded-md bg-sky-50 p-2 text-sky-950 dark:bg-sky-950/40 dark:text-sky-100">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                          <span><b>{ta.fields.aenderung}:</b> {i.aenderung}</span>
                        </p>
                      )}
                      {i.hinweis && i.hinweis.trim() && (
                        <p className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                          <span><b>{ta.fields.hinweis}:</b> {i.hinweis}</span>
                        </p>
                      )}
                    </div>
                  </div>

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
    </section>
  );
}
