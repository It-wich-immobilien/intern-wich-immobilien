// "Are we on track?" (Niclas 09.12.2026, WICH-21): count so far in the running month/year, what we would need by now
// for the target, a forecast to the end, and the same day in earlier months and last year.
// Daily numbers come from kennzahlen_kurs() (migration 0086), up to yesterday (today is not over yet).
//
// Rules:
//  - Mandates are counted on WORKING DAYS (Mon–Fri without public holidays in Bavaria): nobody signs on Sunday.
//    Leads and ad spend come every day, so they are counted on CALENDAR days.
//  - Needed by now = target × elapsed days ÷ days in the month. Forecast = so far ÷ elapsed days × days in the month.
//  - Fewer than 3 elapsed (working) days → "too early to tell": numbers are shown, no forecast and no traffic light.
//  - Comparisons: the same number of days from the 1st of that month (e.g. 1–8 Nov when today is 9 Dec).
//    Before a source has data (e.g. VibeTrack started later) the comparison says "no data", not 0.

export type Tag = { tag: string; auftraege: number; leads: number; leads_meta: number; ausgaben: number };
export type KursDaten = { heute: string; bis: string; tage: Tag[]; erste: { auftraege: string | null; leads: string | null; ausgaben: string | null } };
export type Metrik = "auftraege" | "leads" | "leads_meta" | "ausgaben";

// --- dates as YYYY-MM-DD strings (no time zones) ---
const D = (iso: string) => new Date(`${iso}T12:00:00Z`);
const S = (d: Date) => d.toISOString().slice(0, 10);
export const plus = (iso: string, n: number) => {
  const d = D(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return S(d);
};
export const monatsAnfang = (iso: string, m = 0) => {
  const d = D(iso);
  return S(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1, 12)));
};
export const monatsEnde = (iso: string) => plus(monatsAnfang(iso, 1), -1);

// Easter Sunday (Gauss/Meeus) – for the moving holidays
function ostern(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return S(new Date(Date.UTC(y, month - 1, day, 12)));
}
const feiertagCache = new Map<number, Set<string>>();
// public holidays in Bavaria (our offices and districts are in Upper Franconia)
function feiertage(y: number) {
  let s = feiertagCache.get(y);
  if (s) return s;
  const o = ostern(y);
  s = new Set([
    `${y}-01-01`, `${y}-01-06`, plus(o, -2), plus(o, 1), `${y}-05-01`, plus(o, 39), plus(o, 50), plus(o, 60),
    `${y}-08-15`, `${y}-10-03`, `${y}-11-01`, `${y}-12-25`, `${y}-12-26`,
  ]);
  feiertagCache.set(y, s);
  return s;
}
export function istArbeitstag(iso: string) {
  const dow = D(iso).getUTCDay();
  return dow !== 0 && dow !== 6 && !feiertage(Number(iso.slice(0, 4))).has(iso);
}
// number of counting days from `von` to `bis` (both included)
export function tage(von: string, bis: string, arbeitstage: boolean) {
  if (bis < von) return 0;
  let n = 0;
  for (let d = von; d <= bis; d = plus(d, 1)) if (!arbeitstage || istArbeitstag(d)) n += 1;
  return n;
}

// sum of one figure from `von` to `bis`. streng (comparisons): null if the source has no data for the whole period;
// not streng (our own month / year so far): counts from the first day with data (e.g. website leads since 21 Jan)
export function summe(k: KursDaten, m: Metrik, von: string, bis: string, streng = true) {
  const erste = m === "auftraege" ? k.erste.auftraege : m === "ausgaben" ? k.erste.ausgaben : k.erste.leads;
  if (!erste || erste > bis) return streng ? null : 0;
  if (streng && erste > von) return null;
  let s = 0;
  for (const t of k.tage) if (t.tag >= von && t.tag <= bis) s += Number(t[m]);
  return s;
}

export type Vergleich = { label: "m1" | "m2" | "m3" | "vj"; monat: string; bisTag: string; wert: number | null; ganzerMonat: number | null };
export type Kurs = {
  sofar: number;
  vergangen: number; // elapsed counting days
  gesamt: number; // counting days in the whole month / year
  zuFrueh: boolean;
  prognose: number | null;
  sollBisHeute: number | null; // needed by now for the target (only with a target)
  vergleiche: Vergleich[];
};

const MIN_TAGE = 3;

// running month for one figure
export function monatsKurs(k: KursDaten, m: Metrik, arbeitstage: boolean, ziel: number | null): Kurs {
  const m0 = monatsAnfang(k.heute);
  const bis = k.bis < m0 ? plus(m0, -1) : k.bis; // on the 1st nothing of this month has passed yet
  const vergangen = tage(m0, bis, arbeitstage);
  const gesamt = tage(m0, monatsEnde(m0), arbeitstage);
  const sofar = summe(k, m, m0, bis, false) ?? 0;
  const zuFrueh = vergangen < MIN_TAGE;
  const tagNr = Number(bis.slice(8, 10)) || 0; // compare day 1 … tagNr of earlier months
  const vergleiche: Vergleich[] = ([["m1", -1], ["m2", -2], ["m3", -3], ["vj", -12]] as const).map(([label, off]) => {
    const a = monatsAnfang(k.heute, off);
    const ende = monatsEnde(a);
    const cut = tagNr === 0 ? plus(a, -1) : plus(a, tagNr - 1) > ende ? ende : plus(a, tagNr - 1);
    return { label, monat: a, bisTag: cut, wert: tagNr === 0 ? 0 : summe(k, m, a, cut), ganzerMonat: summe(k, m, a, ende) };
  });
  return {
    sofar,
    vergangen,
    gesamt,
    zuFrueh,
    prognose: zuFrueh || !vergangen ? null : (sofar / vergangen) * gesamt,
    sollBisHeute: ziel == null || !gesamt ? null : (ziel * vergangen) / gesamt,
    vergleiche,
  };
}

// running year for one figure (target per year = monthly target × 12)
export function jahresKurs(k: KursDaten, m: Metrik, arbeitstage: boolean, zielMonat: number | null) {
  const j0 = `${k.heute.slice(0, 4)}-01-01`;
  const jEnde = `${k.heute.slice(0, 4)}-12-31`;
  const bis = k.bis < j0 ? plus(j0, -1) : k.bis;
  // the year starts with the first day of data if a source started later (forecast then on the days with data)
  const erste = m === "auftraege" ? k.erste.auftraege : m === "ausgaben" ? k.erste.ausgaben : k.erste.leads;
  const start = erste && erste > j0 ? erste : j0;
  const vergangen = tage(start, bis, arbeitstage);
  const gesamt = tage(start, jEnde, arbeitstage);
  const sofar = summe(k, m, j0, bis, false) ?? 0;
  const vj0 = plus(j0, 0).replace(/^\d{4}/, String(Number(k.heute.slice(0, 4)) - 1));
  const vjBis = bis.replace(/^\d{4}/, String(Number(k.heute.slice(0, 4)) - 1));
  const vjEnde = jEnde.replace(/^\d{4}/, String(Number(k.heute.slice(0, 4)) - 1));
  return {
    sofar,
    vergangen,
    gesamt,
    prognose: vergangen < MIN_TAGE ? null : (sofar / vergangen) * gesamt,
    zielJahr: zielMonat == null ? null : zielMonat * 12,
    sollBisHeute: zielMonat == null || !gesamt ? null : (zielMonat * 12 * vergangen) / gesamt,
    vorjahrBisHeute: summe(k, m, vj0, vjBis),
    vorjahrGanz: summe(k, m, vj0, vjEnde),
  };
}

// traffic light for a figure with a target (mandates): by the forecast – green from the target, yellow from the
// minimum, red below; grey while it is too early
export function kursAmpel(kurs: { prognose: number | null }, ziel: number, minimum: number): "gruen" | "gelb" | "rot" | "grau" {
  if (kurs.prognose == null) return "grau";
  return kurs.prognose >= ziel ? "gruen" : kurs.prognose >= minimum ? "gelb" : "rot";
}
