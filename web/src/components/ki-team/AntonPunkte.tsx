// Anton's review per ad, with feedback buttons (admins only; WICH-7.5, migration 0064).
// Shows the newest version's ads: picture, verdict, figures, what Anton sees in picture and text, the one change –
// and the feedback form: richtig · teilweise · falsch, reason, correction. A correction becomes a lesson
// PROPOSAL that an admin confirms on the training tab (Marketing → Anton lernt).
import { Check, CircleAlert, GraduationCap, ImageOff, X } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { setFeedback } from "@/lib/ki-team/antonActions";

type Punkt = {
  id: string;
  version_nr: number;
  ref: string;
  ad_id: string | null;
  titel: string | null;
  urteil: string | null;
  inhalt: { zahlen?: string; bild?: string; text?: string; aenderung?: string; hinweis?: string; gruppe?: string };
  bild_pfad: string | null;
  bewertung: "richtig" | "teilweise" | "falsch" | null;
  grund: string | null;
  korrektur: string | null;
  lehre_status: "vorschlag" | "aktiv" | "aus" | null;
};

export async function AntonPunkte({ ticketId, ticketKey }: { ticketId: string; ticketKey: string }) {
  const { t } = await getMessages();
  const ta = t.anton;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_punkte_get", { p_ticket: ticketId });
  if (error) return null;
  const all = (data ?? []) as Punkt[];
  if (all.length === 0) return null;
  const newest = Math.max(...all.map((p) => p.version_nr));
  const punkte = all.filter((p) => p.version_nr === newest);
  const done = punkte.filter((p) => p.bewertung).length;
  const icon = { richtig: Check, teilweise: CircleAlert, falsch: X } as const;
  const tone = {
    richtig: "border-green-600 bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300",
    teilweise: "border-amber-600 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
    falsch: "border-red-600 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300",
  } as const;
  // full class names (Tailwind only finds classes written out in the code)
  const picked = {
    richtig: "has-[:checked]:border-green-600 has-[:checked]:bg-green-50 dark:has-[:checked]:bg-green-950/40",
    teilweise: "has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50 dark:has-[:checked]:bg-amber-950/40",
    falsch: "has-[:checked]:border-red-600 has-[:checked]:bg-red-50 dark:has-[:checked]:bg-red-950/40",
  } as const;

  return (
    <section className="card space-y-4 p-4 md:p-5" aria-labelledby="anton-punkte">
      <header className="space-y-1">
        <h2 id="anton-punkte" className="flex items-center gap-2 font-semibold">
          <GraduationCap className="h-5 w-5 text-brand" aria-hidden /> {ta.feedbackTitle}
        </h2>
        <p className="text-sm text-neutral-600">{ta.feedbackIntro}</p>
        <p className="text-xs text-neutral-500">
          {ta.feedbackProgress.replace("{done}", String(done)).replace("{all}", String(punkte.length)).replace("{nr}", String(newest))}
        </p>
      </header>

      {punkte.map((p) => (
        <article key={p.id} id={`p-${p.id}`} className="grid scroll-mt-20 gap-4 rounded-lg border border-neutral-200 p-3 md:grid-cols-[180px_1fr] dark:border-neutral-800">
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
          <div className="min-w-0 space-y-2 text-sm">
            <p className="font-semibold">
              {p.ref} – {p.titel}: <span className="text-brand">{ta.verdicts[p.urteil as keyof typeof ta.verdicts] ?? p.urteil}</span>
            </p>
            <dl className="space-y-1">
              {(["zahlen", "bild", "text", "aenderung", "hinweis"] as const).map((k) =>
                p.inhalt?.[k] ? (
                  <div key={k}>
                    <dt className="inline font-medium">{ta.fields[k]}: </dt>
                    <dd className="inline whitespace-pre-wrap">{p.inhalt[k]}</dd>
                  </div>
                ) : null,
              )}
            </dl>

            <form action={setFeedback} className="space-y-2 rounded-md bg-neutral-50 p-3 dark:bg-neutral-900">
              <input type="hidden" name="punkt" value={p.id} />
              <input type="hidden" name="back" value={`/tickets/${ticketKey}`} />
              <fieldset className="flex flex-wrap gap-2">
                <legend className="mb-1 text-xs font-medium text-neutral-600">{ta.question}</legend>
                {(["richtig", "teilweise", "falsch"] as const).map((b) => {
                  const Icon = icon[b];
                  return (
                    <label key={b} className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1 text-sm has-[:checked]:font-semibold ${p.bewertung === b ? tone[b] : "border-neutral-300 dark:border-neutral-700"} ${picked[b]}`}>
                      <input type="radio" name="bewertung" value={b} defaultChecked={p.bewertung === b} required className="sr-only" />
                      <Icon className="h-4 w-4" aria-hidden /> {ta.ratings[b]}
                    </label>
                  );
                })}
              </fieldset>
              <label className="block text-xs text-neutral-600">
                {ta.reason}
                <textarea name="grund" defaultValue={p.grund ?? ""} rows={2} maxLength={2000} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm dark:border-neutral-700 dark:bg-neutral-950" />
              </label>
              <label className="block text-xs text-neutral-600">
                {ta.correction}
                <textarea name="korrektur" defaultValue={p.korrektur ?? ""} rows={2} maxLength={2000} placeholder={ta.correctionHint} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm dark:border-neutral-700 dark:bg-neutral-950" />
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
                  {p.bewertung ? ta.saveAgain : ta.save}
                </button>
                {p.lehre_status && <span className="text-xs text-neutral-500">{ta.lessonState[p.lehre_status]}</span>}
              </div>
            </form>
          </div>
        </article>
      ))}
    </section>
  );
}
