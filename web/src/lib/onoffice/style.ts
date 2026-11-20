// Look of onOffice appointments: colour by type of appointment (same in calendar and dashboard),
// time helpers in Berlin time, shorter addresses.
import type { Appointment } from "./data";

export type Tone = { key: string; bar: string; block: string; chip: string; dot: string };

const TONES: Record<string, Tone> = {
  notary: { key: "notary", bar: "bg-brand", block: "border-brand bg-brand text-white", chip: "bg-brand text-white", dot: "bg-brand" },
  viewing: { key: "viewing", bar: "bg-sky-500", block: "border-sky-500 bg-blue-50 text-blue-800", chip: "bg-blue-50 text-blue-800", dot: "bg-sky-500" },
  valuation: { key: "valuation", bar: "bg-amber-500", block: "border-amber-500 bg-amber-50 text-amber-900", chip: "bg-amber-50 text-amber-900", dot: "bg-amber-500" },
  handover: { key: "handover", bar: "bg-green-600", block: "border-green-600 bg-green-50 text-green-700", chip: "bg-green-50 text-green-700", dot: "bg-green-600" },
  private: { key: "private", bar: "bg-neutral-400", block: "border-neutral-400 bg-neutral-100 text-neutral-600", chip: "bg-neutral-100 text-neutral-600", dot: "bg-neutral-400" },
  other: { key: "other", bar: "bg-brand-grey", block: "border-brand-grey bg-neutral-50 text-neutral-800", chip: "bg-neutral-100 text-neutral-700", dot: "bg-brand-grey" },
};

export function toneOf(a: Pick<Appointment, "type_label" | "private" | "subject">): Tone {
  const t = (a.type_label ?? "").toLowerCase();
  if (/notar/.test(t)) return TONES.notary;
  if (a.private || /^privat/i.test(a.subject ?? "")) return TONES.private;
  if (/besichtigung/.test(t)) return TONES.viewing;
  if (/marktpreis|bewertung/.test(t)) return TONES.valuation;
  if (/übergabe|uebergabe/.test(t)) return TONES.handover;
  return TONES.other;
}

// Minutes since midnight, Berlin time
export function berlinMinutes(iso: string) {
  const [h, m] = new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Berlin" }).split(":").map(Number);
  return (h % 24) * 60 + m;
}
export const berlinDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
export const timeOf = (iso: string, locale: string) =>
  new Date(iso).toLocaleTimeString(locale === "de" ? "de-DE" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });

// "Hahnweg 8a, 96149 Breitengüßbach, Deutschland" → without the country
export const shortPlace = (s: string | null) => (s ? s.replace(/,\s*(Deutschland|Germany)\s*$/i, "").trim() : null);

// Don't repeat the type when the subject already starts with it ("Besichtigung · Besichtigung Wohnhaus …")
export const showTypeChip = (a: Pick<Appointment, "type_label" | "subject">) =>
  !!a.type_label && !(a.subject ?? "").toLowerCase().startsWith(a.type_label.toLowerCase());
