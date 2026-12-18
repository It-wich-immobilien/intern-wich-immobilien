// Anton's campaign decision (task 14, Caleb 08.12.2026, migration 0075) as a card instead of a block of text:
// the recommendation as a coloured badge, one sentence, the figures side by side (source vs. best source vs. target),
// reasons, the main uncertainty, what is missing and the next step. Admins only (ki_punkte_get checks aal2).
import type React from "react";
import { ArrowRight, CircleHelp, Check, TriangleAlert } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";

type Zeile = { name: string; leads: number | null; termin: number | null; auftrag: number | null; verkauft: number | null; provision: number | null; rate: number | null };
type Inhalt = {
  art?: string;
  kurz?: string;
  gruende?: string[];
  unsicherheit?: string;
  fehlt?: string[];
  naechster_schritt?: string;
  en?: { kurz?: string; gruende?: string[]; unsicherheit?: string; fehlt?: string[]; naechster_schritt?: string };
  werte?: { quelle?: Zeile; vergleich?: Zeile; ziel?: number };
};
type Punkt = { version_nr: number; ref: string; urteil: string | null; inhalt: Inhalt };

// explicit class maps (Tailwind cannot see dynamic class names)
const BADGE: Record<string, string> = {
  weiterlaufen: "bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300",
  aendern: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  umschichten: "bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
  pausieren: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
};
const EDGE: Record<string, string> = {
  weiterlaufen: "border-l-green-600", aendern: "border-l-amber-400", umschichten: "border-l-sky-500", pausieren: "border-l-red-500",
};

export async function EntscheidungKarte({ ticketId, compact = false, fallback = null }: { ticketId: string; compact?: boolean; fallback?: React.ReactNode }) {
  const { t, locale } = await getMessages();
  const te = t.anton.decision;
  const supabase = await createClient();
  const { data } = await supabase.rpc("ki_punkte_get", { p_ticket: ticketId });
  const punkte = ((data as Punkt[] | null) ?? []).filter((p) => p.ref === "E1" && p.inhalt?.art === "entscheidung");
  if (punkte.length === 0) return <>{fallback}</>; // older runs (before 0075) have only the text version
  const p = punkte.sort((a, b) => b.version_nr - a.version_nr)[0]; // newest version
  // English when the interface is English and Anton's run has the translation (0076); German stays binding
  const useEn = locale === "en" && !!p.inhalt.en?.kurz;
  const merged = useEn ? { ...p.inhalt, ...p.inhalt.en } : p.inhalt;
  // items that are only a heading ("Reasons:") came from an early translation – not shown
  const clean = (xs?: string[]) => (xs ?? []).filter((x) => !(x.trim().endsWith(":") && x.length < 30));
  const i = { ...merged, gruende: clean(merged.gruende), fehlt: clean(merged.fehlt) };
  const u = p.urteil ?? "aendern";
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const num = (n: number | null | undefined, d = 0) => (n == null ? "–" : Number(n).toLocaleString(loc, { maximumFractionDigits: d }));
  const eur = (n: number | null | undefined) => (n == null ? "–" : Number(n).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
  const q = i.werte?.quelle;
  const v = i.werte?.vergleich;
  const ziel = i.werte?.ziel;
  const rows: [string, (z: Zeile) => string][] = [
    [te.rows.leads, (z) => num(z.leads)],
    [te.rows.appointments, (z) => num(z.termin)],
    [te.rows.mandates, (z) => num(z.auftrag)],
    [te.rows.rate, (z) => (z.rate == null ? "–" : `${num(z.rate, 1)} %`)],
    [te.rows.sold, (z) => num(z.verkauft)],
    [te.rows.commission, (z) => eur(z.provision)],
  ];

  return (
    <section className={`space-y-4 rounded-lg border border-l-4 border-neutral-200 p-4 dark:border-neutral-800 ${EDGE[u] ?? ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${BADGE[u] ?? BADGE.aendern}`}>
          {te.verdicts[u as keyof typeof te.verdicts] ?? u}
        </span>
        <span className="text-xs text-neutral-500">{te.byAnton.replace("{nr}", String(p.version_nr))}</span>
      </div>
      {i.kurz && <p className="text-lg font-semibold leading-snug">{i.kurz}</p>}

      {/* the figures side by side: this source, the best source, the target */}
      {q && v && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-neutral-600">
              <tr className="border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-1.5 pr-3 text-left font-medium" />
                <th className="px-3 py-1.5 text-right font-semibold">{q.name}</th>
                <th className="px-3 py-1.5 text-right font-medium">{te.compare.replace("{name}", v.name)}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, f], n) => {
                const isRate = n === 3;
                const low = isRate && q.rate != null && ziel != null && q.rate < ziel;
                return (
                  <tr key={label} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                    <td className="py-1.5 pr-3 text-neutral-600">
                      {label}
                      {isRate && ziel != null && <span className="ml-1 text-xs text-neutral-500">({te.target.replace("{v}", num(ziel, 1))})</span>}
                    </td>
                    <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${low ? "text-red-700 dark:text-red-400" : ""}`}>{f(q)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-neutral-700 dark:text-neutral-300">{f(v)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(i.gruende?.length ?? 0) > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold">{te.reasons}</p>
          <ul className="space-y-1 text-sm">
            {i.gruende!.map((g) => (
              <li key={g} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden /> {g}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!compact && i.unsicherheit && (
        <p className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span><b>{te.uncertainty}:</b> {i.unsicherheit}</span>
        </p>
      )}
      {!compact && (i.fehlt?.length ?? 0) > 0 && (
        <div className="text-sm">
          <p className="mb-1 flex items-center gap-1.5 font-semibold"><CircleHelp className="h-4 w-4" aria-hidden /> {te.missing}</p>
          <ul className="list-disc space-y-0.5 pl-6 text-neutral-700 dark:text-neutral-300">
            {i.fehlt!.map((f) => <li key={f}>{f}</li>)}
          </ul>
        </div>
      )}
      {i.naechster_schritt && (
        <p className="flex items-start gap-2 rounded-md bg-sky-50 p-2 text-sm text-sky-950 dark:bg-sky-950/40 dark:text-sky-100">
          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span><b>{te.next}:</b> {i.naechster_schritt}</span>
        </p>
      )}
      <p className="text-xs text-neutral-500">{useEn || locale !== "en" ? te.footer : te.footerGerman}</p>
    </section>
  );
}
