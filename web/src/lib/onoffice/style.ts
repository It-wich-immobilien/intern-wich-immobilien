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

// ---------- Colour per person (calendar "Farbe nach: Person", Team-Tag view) ----------
// Fixed palette, assigned in the order of the team list (sorted by name) → everyone keeps the same colour.
const PERSON_TONES: Tone[] = [
  { key: "p0", bar: "bg-indigo-500", block: "border-indigo-500 bg-indigo-50 text-indigo-900", chip: "bg-indigo-50 text-indigo-900", dot: "bg-indigo-500" },
  { key: "p1", bar: "bg-emerald-500", block: "border-emerald-500 bg-emerald-50 text-emerald-900", chip: "bg-emerald-50 text-emerald-900", dot: "bg-emerald-500" },
  { key: "p2", bar: "bg-rose-500", block: "border-rose-500 bg-rose-50 text-rose-900", chip: "bg-rose-50 text-rose-900", dot: "bg-rose-500" },
  { key: "p3", bar: "bg-amber-500", block: "border-amber-500 bg-amber-50 text-amber-900", chip: "bg-amber-50 text-amber-900", dot: "bg-amber-500" },
  { key: "p4", bar: "bg-cyan-500", block: "border-cyan-500 bg-cyan-50 text-cyan-900", chip: "bg-cyan-50 text-cyan-900", dot: "bg-cyan-500" },
  { key: "p5", bar: "bg-violet-500", block: "border-violet-500 bg-violet-50 text-violet-900", chip: "bg-violet-50 text-violet-900", dot: "bg-violet-500" },
  { key: "p6", bar: "bg-lime-600", block: "border-lime-600 bg-lime-50 text-lime-900", chip: "bg-lime-50 text-lime-900", dot: "bg-lime-600" },
  { key: "p7", bar: "bg-orange-500", block: "border-orange-500 bg-orange-50 text-orange-900", chip: "bg-orange-50 text-orange-900", dot: "bg-orange-500" },
  { key: "p8", bar: "bg-teal-600", block: "border-teal-600 bg-teal-50 text-teal-900", chip: "bg-teal-50 text-teal-900", dot: "bg-teal-600" },
  { key: "p9", bar: "bg-pink-500", block: "border-pink-500 bg-pink-50 text-pink-900", chip: "bg-pink-50 text-pink-900", dot: "bg-pink-500" },
];

export type PersonStyle = { tone: Tone; initials: string; name: string; username: string | null };

// Same colours as in the onOffice calendar (Caleb, 20.11.2026): Niclas blue, Andreas green, Hannah orange,
// Sandra yellow, Caleb turquoise. Matched by name / username; everyone else gets a colour from the palette.
const FIXED: { test: RegExp; tone: Tone }[] = [
  { test: /niclas|\bwich\b/i, tone: { key: "blue", bar: "bg-blue-600", block: "border-blue-600 bg-blue-50 text-blue-900", chip: "bg-blue-50 text-blue-900", dot: "bg-blue-600" } },
  { test: /andreas|murrmann/i, tone: { key: "green", bar: "bg-green-500", block: "border-green-500 bg-green-50 text-green-900", chip: "bg-green-50 text-green-900", dot: "bg-green-500" } },
  { test: /hannah|br(ü|ue)tting/i, tone: { key: "orange", bar: "bg-orange-400", block: "border-orange-400 bg-orange-50 text-orange-900", chip: "bg-orange-50 text-orange-900", dot: "bg-orange-400" } },
  { test: /sandra|schneider/i, tone: { key: "yellow", bar: "bg-yellow-400", block: "border-yellow-400 bg-yellow-50 text-yellow-900", chip: "bg-yellow-50 text-yellow-900", dot: "bg-yellow-400" } },
  { test: /caleb|james/i, tone: { key: "cyan", bar: "bg-cyan-400", block: "border-cyan-400 bg-cyan-100 text-cyan-950", chip: "bg-cyan-100 text-cyan-950", dot: "bg-cyan-400" } },
];

// "Niclas Wich" → "NW", "Murrmann, Andreas" → "AM", "hbruetting" → "HB"
export function initialsOf(name: string): string {
  const n = name.includes(",") ? name.split(",").reverse().join(" ") : name;
  const parts = n.trim().split(/[\s.\-_]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0] ?? "?").slice(0, 2).toUpperCase();
}

export function personStyles(users: { id: string; name: string | null; username: string | null }[]): Map<string, PersonStyle> {
  const sorted = [...users].sort((a, b) => (a.name ?? a.username ?? a.id).localeCompare(b.name ?? b.username ?? b.id, "de"));
  const out = new Map<string, PersonStyle>();
  let next = 0;
  for (const u of sorted) {
    const name = u.name ?? u.username ?? u.id;
    const fixed = FIXED.find((f) => f.test.test(`${u.name ?? ""} ${u.username ?? ""}`));
    const tone = fixed?.tone ?? PERSON_TONES[next++ % PERSON_TONES.length];
    out.set(u.id, { tone, initials: initialsOf(name), name, username: u.username });
  }
  return out;
}

// onOffice writes the person as text ("Niclas", "hbruetting", "Murrmann, Andreas") → find the colleague
export function findPerson(persons: Map<string, PersonStyle>, text: string): PersonStyle | null {
  const v = text.trim().toLowerCase();
  if (!v) return null;
  const vParts = v.split(/[\s,]+/).filter((x) => x.length > 1);
  for (const p of persons.values()) {
    const name = p.name.toLowerCase();
    const parts = name.split(/[\s,]+/).filter((x) => x.length > 1);
    if (name === v || p.username?.toLowerCase() === v || parts.includes(v) || (v.length > 3 && name.includes(v))) return p;
    if (vParts.length > 1 && vParts.every((x) => parts.includes(x))) return p; // "Murrmann, Andreas"
  }
  return null;
}

// "2025-10-21 10:28:44" → "21.10.2025 10:28"
export function formatOnOfficeDate(s: string, locale: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s);
  if (!m) return s;
  const date = locale === "de" ? `${m[3]}.${m[2]}.${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`;
  return m[4] && `${m[4]}:${m[5]}` !== "00:00" ? `${date} ${m[4]}:${m[5]}` : date;
}

// "01:30:00" → "1:30 h", "00:45:00" → "45 min", "00:00:00" / "0" → ""
export function formatDuration(s: string): string {
  const m = /^(\d+):(\d{2})(?::\d{2})?$/.exec(s.trim());
  const minutes = m ? Number(m[1]) * 60 + Number(m[2]) : Number(s) || 0;
  if (!minutes) return "";
  return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} h` : `${minutes} min`;
}
