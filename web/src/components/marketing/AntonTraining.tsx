// Marketing → "Anton lernt" (admins; WICH-7.5, migration 0064).
// How often Anton was right, the lesson proposals from feedback (confirm, edit or discard), the active lessons he
// gets with every run (switch off), and the latest feedback. "Training" = these lessons + examples, no model retraining.
import Link from "next/link";
import { Check, CircleAlert, GraduationCap, Lightbulb, Power, X } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { addLesson, setLesson } from "@/lib/ki-team/antonActions";

type Lehre = {
  id: number;
  text: string;
  status: "vorschlag" | "aktiv" | "aus";
  created_at: string;
  aus_punkt: string | null;
  ticket_key: string | null;
  bewertung: string | null;
  grund: string | null;
};
type Stat = { punkte: number; bewertet: number; richtig: number; teilweise: number; falsch: number };
type JeUrteil = { urteil: string; bewertet: number; richtig: number; teilweise: number; falsch: number };
type Letzte = { updated_at: string; bewertung: "richtig" | "teilweise" | "falsch"; grund: string | null; korrektur: string | null; titel: string | null; urteil: string | null; ticket_key: string };

export async function AntonTraining() {
  const { t, locale } = await getMessages();
  const ta = t.anton;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_lernen_get", { p_agent: "anton" });
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const lehren = (data.lehren ?? []) as Lehre[];
  const stat = data.statistik as Stat;
  const jeUrteil = (data.je_urteil ?? []) as JeUrteil[];
  const letzte = (data.letzte ?? []) as Letzte[];
  const vorschlaege = lehren.filter((l) => l.status === "vorschlag");
  const aktiv = lehren.filter((l) => l.status === "aktiv");
  const aus = lehren.filter((l) => l.status === "aus");
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((100 * a) / b)} %` : "–");
  const day = (d: string) => new Date(d).toLocaleDateString(locale === "en" ? "en-GB" : "de-DE", { dateStyle: "medium", timeZone: "Europe/Berlin" });
  const icon = { richtig: Check, teilweise: CircleAlert, falsch: X } as const;
  const field = "w-full rounded-md border border-neutral-300 p-2 text-sm dark:border-neutral-700 dark:bg-neutral-950";

  return (
    <div className="space-y-8">
      <p className="flex items-start gap-2 text-sm text-neutral-600">
        <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden /> {ta.trainingIntro}
      </p>

      {/* how often Anton was right */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{ta.statsHeading}</h2>
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            [ta.statReviewed, `${stat.bewertet} / ${stat.punkte}`],
            [ta.ratings.richtig, pct(stat.richtig, stat.bewertet)],
            [ta.ratings.teilweise, pct(stat.teilweise, stat.bewertet)],
            [ta.ratings.falsch, pct(stat.falsch, stat.bewertet)],
          ].map(([label, value]) => (
            <div key={label} className="card p-4">
              <p className="text-xs text-neutral-500">{label}</p>
              <p className="text-2xl font-bold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
        {jeUrteil.length > 0 && (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-500">
                <tr>
                  <th className="p-2">{ta.verdictCol}</th>
                  <th className="p-2 text-right">{ta.statReviewed}</th>
                  <th className="p-2 text-right">{ta.ratings.richtig}</th>
                  <th className="p-2 text-right">{ta.ratings.teilweise}</th>
                  <th className="p-2 text-right">{ta.ratings.falsch}</th>
                </tr>
              </thead>
              <tbody>
                {jeUrteil.map((u) => (
                  <tr key={u.urteil} className="border-t border-neutral-100 dark:border-neutral-800">
                    <td className="p-2">{ta.verdicts[u.urteil as keyof typeof ta.verdicts] ?? u.urteil}</td>
                    <td className="p-2 text-right tabular-nums">{u.bewertet}</td>
                    <td className="p-2 text-right tabular-nums">{pct(u.richtig, u.bewertet)}</td>
                    <td className="p-2 text-right tabular-nums">{pct(u.teilweise, u.bewertet)}</td>
                    <td className="p-2 text-right tabular-nums">{pct(u.falsch, u.bewertet)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* lessons */}
      <section id="lehren" className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">{ta.proposalsHeading}</h2>
        <p className="text-sm text-neutral-600">{ta.proposalsIntro}</p>
        {vorschlaege.length === 0 && <p className="card p-4 text-sm text-neutral-600">{ta.noProposals}</p>}
        {vorschlaege.map((l) => (
          <form key={l.id} action={setLesson} className="card space-y-2 p-4">
            <input type="hidden" name="id" value={l.id} />
            <p className="flex items-center gap-1 text-xs text-neutral-500">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden />
              {ta.fromFeedback.replace("{ad}", l.aus_punkt ?? "–")}{" "}
              {l.ticket_key && <Link href={`/tickets/${l.ticket_key}`} className="underline">{l.ticket_key}</Link>}
              {l.grund ? ` · ${l.grund}` : ""}
            </p>
            <textarea name="text" defaultValue={l.text} rows={2} maxLength={1000} className={field} aria-label={ta.lessonText} />
            <div className="flex flex-wrap gap-2">
              <button name="status" value="aktiv" className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
                <Check className="h-4 w-4" aria-hidden /> {ta.confirm}
              </button>
              <button name="status" value="aus" className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-3 py-1.5 text-sm dark:border-neutral-700">
                <X className="h-4 w-4" aria-hidden /> {ta.discard}
              </button>
            </div>
          </form>
        ))}

        <h2 className="pt-2 text-lg font-semibold">{ta.activeHeading}</h2>
        <p className="text-sm text-neutral-600">{ta.activeIntro}</p>
        {aktiv.length === 0 && <p className="card p-4 text-sm text-neutral-600">{ta.noActive}</p>}
        <ul className="space-y-2">
          {aktiv.map((l) => (
            <li key={l.id} className="card flex items-start justify-between gap-3 p-3 text-sm">
              <span className="whitespace-pre-wrap">{l.text}</span>
              <form action={setLesson}>
                <input type="hidden" name="id" value={l.id} />
                <button name="status" value="aus" className="inline-flex shrink-0 items-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700">
                  <Power className="h-3.5 w-3.5" aria-hidden /> {ta.switchOff}
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addLesson} className="card space-y-2 p-4">
          <label className="block text-sm font-medium">
            {ta.newLesson}
            <textarea name="text" rows={2} maxLength={1000} required minLength={5} placeholder={ta.newLessonHint} className={`mt-1 ${field}`} />
          </label>
          <button className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">{ta.addLesson}</button>
        </form>
        {aus.length > 0 && (
          <details className="card p-3 text-sm">
            <summary className="cursor-pointer text-neutral-600">{ta.offHeading.replace("{n}", String(aus.length))}</summary>
            <ul className="mt-2 space-y-2">
              {aus.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3">
                  <span className="whitespace-pre-wrap text-neutral-500">{l.text}</span>
                  <form action={setLesson}>
                    <input type="hidden" name="id" value={l.id} />
                    <button name="status" value="aktiv" className="shrink-0 rounded-md border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700">{ta.switchOn}</button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* latest feedback */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{ta.latestHeading}</h2>
        {letzte.length === 0 && <p className="card p-4 text-sm text-neutral-600">{ta.noFeedback}</p>}
        <ul className="space-y-2">
          {letzte.map((f, i) => {
            const Icon = icon[f.bewertung];
            return (
              <li key={i} className="card space-y-1 p-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <Icon className="h-4 w-4" aria-hidden /> <b>{ta.ratings[f.bewertung]}</b> · {f.titel} ·{" "}
                  {ta.verdicts[f.urteil as keyof typeof ta.verdicts] ?? f.urteil} ·{" "}
                  <Link href={`/tickets/${f.ticket_key}`} className="underline">{f.ticket_key}</Link> · {day(f.updated_at)}
                </p>
                {f.grund && <p className="text-neutral-600">{ta.reason}: {f.grund}</p>}
                {f.korrektur && <p className="text-neutral-600">{ta.correction}: {f.korrektur}</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
