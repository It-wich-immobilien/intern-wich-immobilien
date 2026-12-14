// Shared text helpers for "Vorschläge aus den Zahlen" (migration 0073): used by the KPIs tab and by "Heute".
// fill() replaces the {name} placeholders of a rule text with the figures of one suggestion.
import { singularOne } from "@/lib/i18n-count";
import type { Locale, Messages } from "@/i18n/config";

export type Regel = "engpass" | "engpass_meta" | "quelle_schwach" | "anzeige_teuer" | "cpm_haus" | "chance" | "luecke" | "kategorie" | "landkreis";
export type Vorschlag = { id: string; regel: Regel; z: Record<string, string | number | null> };
export type VorschlaegeAntwort = { vorschlaege: Vorschlag[]; versteckt: number; gestartet: { id: string; ticket: string | null; am: string }[] };

// rules that are housekeeping, not ideas: on "Heute" they appear as a red alert (luecke) or as a task (zuordnen)
export const HAUSHALT: Regel[] = ["luecke", "kategorie", "landkreis"];

export function vorschlagFill(t: Messages, locale: Locale) {
  const tv = t.kennzahlen.vorschlaege;
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const num = (n: unknown, d = 1) => Number(n ?? 0).toLocaleString(loc, { maximumFractionDigits: d });
  const eur = (n: unknown) => Number(n ?? 0).toLocaleString(loc, { style: "currency", currency: "EUR", maximumFractionDigits: Number(n) < 100 ? 2 : 0 });
  const day = (d: unknown) => (d ? new Date(String(d)).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" }) : tv.never);
  // numbers as numbers, money fields as euros, everything else as text
  return (s: string, z: Record<string, string | number | null>) =>
    singularOne(s.replace(/\{(\w+)\}/g, (_, k: string) => {
      if (k === "schritt") return tv.steps[String(z.schritt) as keyof typeof tv.steps] ?? String(z.schritt);
      if (k === "feed") return tv.feeds[String(z.feed) as keyof typeof tv.feeds] ?? String(z.feed);
      if (k === "kategorie") return t.kennzahlen.kategorien.names[String(z.kategorie) as keyof typeof t.kennzahlen.kategorien.names] ?? String(z.kategorie);
      if (k === "stand") return day(z.stand);
      if (["ausgaben", "kpl", "avg_kpl", "cpm", "grenze"].includes(k)) return eur(z[k]);
      const v = z[k];
      return typeof v === "number" ? num(v) : String(v ?? "–");
    }));
}
