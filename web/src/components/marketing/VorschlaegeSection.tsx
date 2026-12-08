// "Vorschläge aus den Zahlen" after Niclas's prototype (Fassung 6), WICH-7.8, migration 0073.
// Fixed rules over the real numbers; each card: what, a short sentence, one action, "Warum?" (rule + figures +
// source) and "Nicht jetzt". Nothing starts by itself. Admins only (inside the KPIs tab).
import Link from "next/link";
import { Bot, CalendarX, CircleCheck, DatabaseZap, EyeOff, Gauge, MapPin, Sparkles, Tags, Target } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";
import { hideVorschlag, showHiddenVorschlaege, startVorschlag } from "@/lib/marketing/vorschlagActions";

type Regel = "engpass" | "engpass_meta" | "quelle_schwach" | "anzeige_teuer" | "cpm_haus" | "chance" | "luecke" | "kategorie" | "landkreis";
type Vorschlag = { id: string; regel: Regel; z: Record<string, string | number | null> };
type Antwort = { vorschlaege: Vorschlag[]; versteckt: number; gestartet: { id: string; ticket: string | null; am: string }[] };

const ICON: Record<Regel, typeof Target> = {
  engpass: Target, engpass_meta: CalendarX, quelle_schwach: Target, anzeige_teuer: Bot,
  cpm_haus: Gauge, chance: Sparkles, luecke: DatabaseZap, kategorie: Tags, landkreis: MapPin,
};
// colour of the left edge: problem (red), money/cost (amber), chance (green), housekeeping (grey)
const EDGE: Record<Regel, string> = {
  engpass: "border-l-red-500", engpass_meta: "border-l-red-500", quelle_schwach: "border-l-amber-400", anzeige_teuer: "border-l-amber-400",
  cpm_haus: "border-l-amber-400", chance: "border-l-green-600", luecke: "border-l-neutral-400", kategorie: "border-l-neutral-400", landkreis: "border-l-neutral-400",
};

export async function VorschlaegeSection() {
  const { t, locale } = await getMessages();
  const tv = t.kennzahlen.vorschlaege;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_vorschlaege");
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const a = data as Antwort;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const num = (n: unknown, d = 1) => Number(n ?? 0).toLocaleString(loc, { maximumFractionDigits: d });
  const eur = (n: unknown) => Number(n ?? 0).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: Number(n) < 100 ? 2 : 0 });
  const day = (d: unknown) => (d ? new Date(String(d)).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" }) : tv.never);
  // fill {name} placeholders: numbers as numbers, *_eur as euros, everything else as text
  const fill = (s: string, z: Record<string, string | number | null>) =>
    s.replace(/\{(\w+)\}/g, (_, k: string) => {
      if (k === "schritt") return tv.steps[String(z.schritt) as keyof typeof tv.steps] ?? String(z.schritt);
      if (k === "feed") return tv.feeds[String(z.feed) as keyof typeof tv.feeds] ?? String(z.feed);
      if (k === "kategorie") return t.kennzahlen.kategorien.names[String(z.kategorie) as keyof typeof t.kennzahlen.kategorien.names] ?? String(z.kategorie);
      if (k === "stand") return day(z.stand);
      if (["ausgaben", "kpl", "avg_kpl", "cpm", "grenze"].includes(k)) return eur(z[k]);
      const v = z[k];
      return typeof v === "number" ? num(v) : String(v ?? "–");
    });

  return (
    <section id="vorschlaege" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {tv.heading}
          {a.vorschlaege.length > 0 && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-white">{a.vorschlaege.length}</span>}
        </h2>
        {a.versteckt > 0 && (
          <form action={showHiddenVorschlaege}>
            <button className="text-sm text-neutral-600 underline decoration-dotted underline-offset-2 hover:text-neutral-900">
              {tv.showHidden.replace("{n}", String(a.versteckt))}
            </button>
          </form>
        )}
      </div>

      {a.vorschlaege.length === 0 ? (
        <p className="card flex items-center gap-2 p-4 text-sm text-neutral-600">
          <CircleCheck className="h-4 w-4 text-green-600" aria-hidden /> {tv.none}
        </p>
      ) : (
        <ul className="space-y-3">
          {a.vorschlaege.map((v) => {
            const tx = tv.rules[v.regel];
            const Icon = ICON[v.regel];
            const warum = [...tx.warum.map((w: string) => fill(w, v.z))];
            if (v.regel === "anzeige_teuer" && Number(v.z.weitere) > 0) warum.push(fill(tv.more, v.z));
            return (
              <li key={v.id} className={`card border-l-4 p-4 ${EDGE[v.regel]}`}>
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" aria-hidden />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="font-semibold">{fill(tx.titel, v.z)}</p>
                    <p className="text-sm text-neutral-700 dark:text-neutral-300">
                      {fill(v.regel === "anzeige_teuer" && Number(v.z.leads) === 0 ? tv.rules.anzeige_teuer.satzOhne : tx.satz, v.z)}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <form action={startVorschlag}>
                        <input type="hidden" name="id" value={v.id} />
                        <button className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">{tx.knopf}</button>
                      </form>
                      <form action={hideVorschlag}>
                        <input type="hidden" name="id" value={v.id} />
                        <button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm text-neutral-600 hover:bg-neutral-100 dark:hover:bg-neutral-800">
                          <EyeOff className="h-4 w-4" aria-hidden /> {tv.notNow}
                        </button>
                      </form>
                    </div>
                    <p className="text-xs text-neutral-500">{tx.danach}</p>
                    <details className="text-sm">
                      <summary className="cursor-pointer text-neutral-600 hover:text-neutral-900">{tv.why}</summary>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700 dark:text-neutral-300">
                        {warum.map((w) => <li key={w}>{w}</li>)}
                      </ul>
                      <p className="mt-1 text-xs text-neutral-500">{tv.sources[v.regel === "luecke" || v.regel === "kategorie" || v.regel === "landkreis" || v.regel === "cpm_haus" || v.regel === "anzeige_teuer" ? "meta" : "akquise"]}</p>
                    </details>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {a.gestartet.length > 0 && (
        <p className="text-xs text-neutral-500">
          {tv.started}{" "}
          {a.gestartet.filter((g) => g.ticket).map((g, n) => (
            <span key={g.id}>
              {n > 0 && " · "}
              <Link href={`/tickets/${g.ticket}`} className="underline underline-offset-2 hover:text-neutral-800">{g.ticket}</Link>
            </span>
          ))}
        </p>
      )}
      <p className="text-xs text-neutral-500">{tv.legend}</p>
    </section>
  );
}
