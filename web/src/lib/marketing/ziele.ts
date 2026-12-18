// Targets after Niclas (09.12.2026): the six values in kennzahlen_ziele are fixed MINIMUMS; the TARGET is the average
// of the last three completed months, never worse than the minimum; fewer than three months with data → target =
// minimum. The actual value of a card is the last completed month. Shared by the KPI overview and "Heute".
import type { ZielKey } from "@/components/marketing/ZieleUeberblick";

export type MonatsWerte = {
  monat: string;
  auftraege_monat: number;
  leads: number;
  termine: number;
  auftraege: number;
  meta_ausgaben: number;
  meta_verkaeufer_leads: number;
};

const div = (x: number, y: number, f = 1) => (y > 0 ? (x * f) / y : null);

// value of one card in one month (null = no data, e.g. no leads that month)
export function monatsWert(k: ZielKey, m: MonatsWerte | undefined): number | null {
  if (!m) return null;
  switch (k) {
    case "auftraege_monat":
      return Number(m.auftraege_monat);
    case "lead_termin":
      return div(Number(m.termine), Number(m.leads), 100);
    case "termin_auftrag":
      return div(Number(m.auftraege), Number(m.termine), 100);
    case "lead_auftrag":
      return div(Number(m.auftraege), Number(m.leads), 100);
    case "kosten_lead":
      return div(Number(m.meta_ausgaben), Number(m.meta_verkaeufer_leads));
    case "roas":
      return null; // needs the Akquise data (WICH-18)
  }
}

// target = average of the three months, never worse than the minimum (hoch: higher is better; costs: lower is better)
export function zielInfo(k: ZielKey, minimum: number, monate: MonatsWerte[], hoch: boolean) {
  const werte = monate.slice(-3).map((m) => monatsWert(k, m));
  const voll = werte.length === 3 && werte.every((v) => v != null && Number.isFinite(v));
  const schnitt = voll ? (werte as number[]).reduce((s, v) => s + v, 0) / 3 : null;
  const ziel = schnitt == null ? minimum : hoch ? Math.max(minimum, schnitt) : Math.min(minimum, schnitt);
  return { ziel, schnitt, ausSchnitt: schnitt != null };
}
