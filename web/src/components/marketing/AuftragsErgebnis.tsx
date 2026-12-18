// "Was aus den Aufträgen wurde" – what became of the mandates started in the period, from onOffice (WICH-7.5,
// Caleb 07.12.2026, migration 0067). Four groups: sold / notary planned / on the market / ended without sale,
// with closing rate and open potential. All mandates (not only Meta) – the link lead ↔ onOffice estate comes
// with WICH-18. Admins only (inside the KPIs tab). No customer data; nothing here goes to an AI.
import { Ban, CalendarClock, Home, Info, Megaphone, TriangleAlert } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";

type Gruppe = { anzahl: number; angebotspreis: number; verkaufspreis: number; provision: number; mit_provision: number };
type Key = "verkauft" | "notartermin" | "in_vermarktung" | "beendet";
type Antwort = {
  gruppen: Partial<Record<Key | "zuordnen", Gruppe>>;
  zuordnen: { status: string; anzahl: number }[];
  dauer_tage: number | null;
  ohne_datum: number;
  stand: string | null;
};

const EMPTY: Gruppe = { anzahl: 0, angebotspreis: 0, verkaufspreis: 0, provision: 0, mit_provision: 0 };

// explicit class maps (Tailwind cannot see dynamic class names)
const STYLE: Record<Key, { box: string; bar: string; icon: string; Icon: typeof Home }> = {
  verkauft: { box: "border-green-600 bg-green-50 dark:bg-green-950/30", bar: "bg-green-600", icon: "text-green-700 dark:text-green-400", Icon: Home },
  notartermin: { box: "border-sky-500 bg-sky-50 dark:bg-sky-950/30", bar: "bg-sky-500", icon: "text-sky-700 dark:text-sky-400", Icon: CalendarClock },
  in_vermarktung: { box: "border-amber-500 bg-amber-50 dark:bg-amber-950/30", bar: "bg-amber-400", icon: "text-amber-700 dark:text-amber-400", Icon: Megaphone },
  beendet: { box: "border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900", bar: "bg-neutral-400", icon: "text-neutral-500", Icon: Ban },
};
const ORDER: Key[] = ["verkauft", "notartermin", "in_vermarktung", "beendet"];

export async function AuftragsErgebnis({ von, bis, nurMeta }: { von: string; bis: string; nurMeta: boolean }) {
  const { t, locale } = await getMessages();
  const te = t.kennzahlen.trichter.ergebnis;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_auftraege", { p_von: von, p_bis: bis });
  if (error || !data) return <Alert kind="error">{t.kennzahlen.loadError}{error?.message ? ` (${error.message})` : ""}</Alert>;
  const a = data as Antwort;

  const loc = locale === "en" ? "en-GB" : "de-DE";
  const eur = (n: number) => Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const num = (n: number) => Math.round(Number(n)).toLocaleString(loc);
  const pct = (x: number, y: number) => (y > 0 ? `${Math.round((100 * x) / y)} %` : "–");
  const day = (d: string) => new Date(d).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" });

  const g = (k: Key) => a.gruppen[k] ?? EMPTY;
  const total = ORDER.reduce((s, k) => s + g(k).anzahl, 0);
  const sold = g("verkauft");
  const ended = g("beendet");
  const open = { anzahl: g("notartermin").anzahl + g("in_vermarktung").anzahl, wert: g("notartermin").angebotspreis + g("in_vermarktung").angebotspreis };

  // one line per box: the money that belongs to it
  const detail: Record<Key, string> = {
    verkauft: sold.anzahl > 0 ? te.detailSold.replace("{sum}", eur(sold.verkaufspreis)).replace("{commission}", eur(sold.provision)) : "",
    notartermin: g("notartermin").anzahl > 0 ? te.detailOffer.replace("{sum}", eur(g("notartermin").angebotspreis)) : "",
    in_vermarktung: g("in_vermarktung").anzahl > 0 ? te.detailOffer.replace("{sum}", eur(g("in_vermarktung").angebotspreis)) : "",
    beendet: "",
  };

  return (
    <div id="auftraege" className="card scroll-mt-20 space-y-4 p-4 md:p-5">
      <div>
        <h3 className="font-semibold">{te.heading}</h3>
        <p className="text-sm text-neutral-600">
          {te.sub}
          {a.stand ? ` · ${te.stand.replace("{day}", day(a.stand))}` : ""}
        </p>
      </div>

      {a.stand == null ? (
        <p className="flex items-start gap-2 text-sm text-neutral-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {te.noData}
        </p>
      ) : total === 0 ? (
        <p className="text-sm text-neutral-600">{te.empty}</p>
      ) : (
        <>
          {/* one bar = all mandates of the period, split into the four groups */}
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
            {ORDER.map((k) =>
              g(k).anzahl > 0 ? <div key={k} className={STYLE[k].bar} style={{ width: `${(100 * g(k).anzahl) / total}%` }} /> : null,
            )}
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ORDER.map((k) => {
              const { box, icon, Icon } = STYLE[k];
              return (
                <li key={k} className={`rounded-xl border-2 p-3 ${box}`}>
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-neutral-600">
                    <Icon className={`h-4 w-4 ${icon}`} aria-hidden /> {te.groups[k]}
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums">
                    {num(g(k).anzahl)} <span className="text-base font-medium text-neutral-500">{pct(g(k).anzahl, total)}</span>
                  </p>
                  <p className="text-xs text-neutral-600">{te.explain[k]}</p>
                  {detail[k] && <p className="mt-1 text-sm font-medium">{detail[k]}</p>}
                </li>
              );
            })}
          </ul>

          <div className="space-y-1 text-sm">
            <p>
              {te.story
                .replace("{total}", num(total))
                .replace("{sold}", num(sold.anzahl))
                .replace("{open}", num(open.anzahl))
                .replace("{ended}", num(ended.anzahl))}
            </p>
            <p>
              <span className="font-semibold">{te.closing.replace("{p}", pct(sold.anzahl, sold.anzahl + ended.anzahl))}</span>{" "}
              <span className="text-neutral-600">{te.closingHow}</span>
            </p>
            {open.anzahl > 0 && <p>{te.potential.replace("{n}", num(open.anzahl)).replace("{sum}", eur(open.wert))}</p>}
            {a.dauer_tage != null && <p className="text-neutral-600">{te.duration.replace("{days}", num(a.dauer_tage))}</p>}
          </div>
        </>
      )}

      {a.zuordnen.length > 0 && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{te.unassigned.replace("{list}", a.zuordnen.map((z) => `${z.status} (${num(z.anzahl)})`).join(" · "))}</span>
        </p>
      )}
      <p className="flex items-start gap-1.5 text-xs text-neutral-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {nurMeta ? te.noteMeta : te.note}
          {a.ohne_datum > 0 ? ` ${te.withoutDate.replace("{n}", num(a.ohne_datum))}` : ""}
        </span>
      </p>
    </div>
  );
}
