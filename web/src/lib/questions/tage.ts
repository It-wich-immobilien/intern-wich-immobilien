// Days for tasks (WICH-26.2, rules T2 and T3 of the build package). A working day is Monday to Friday
// without Bavarian holidays (table public_holidays, the same as is_working_day in the database).
// Days are strings "YYYY-MM-DD" in German time.

export const berlinDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const berlinHour = (d: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).formatToParts(d).find((x) => x.type === "hour")?.value ?? 0);

const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 Sunday … 6 Saturday
export const plusDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const isWorking = (day: string, holidays: Set<string>) => weekday(day) >= 1 && weekday(day) <= 5 && !holidays.has(day);
export function nextWorking(day: string, holidays: Set<string>) {
  let d = plusDays(day, 1);
  while (!isWorking(d, holidays)) d = plusDays(d, 1);
  return d;
}
export function addWorking(day: string, n: number, holidays: Set<string>) {
  let d = day;
  for (let i = 0; i < n; i++) d = nextWorking(d, holidays);
  return d;
}

// the ISO time of a German day and hour (summer and winter time)
export function berlinIso(day: string, hour: number) {
  for (const off of [1, 2]) {
    const d = new Date(`${day}T${String(hour - off).padStart(2, "0")}:00:00Z`);
    if (Number.isNaN(d.getTime())) continue;
    if (berlinDay(d) === day && berlinHour(d) === hour) return d.toISOString();
  }
  return new Date(`${day}T${String(hour - 1).padStart(2, "0")}:00:00Z`).toISOString();
}

export type Proposal = { day: string; hour: number; iso: string };

// T2: broken or returned → the next working day; otherwise the next Friday at least two working days away;
// if there is none within two weeks, three working days. A day means: done that day by 18:00.
// T3 (urgent): now plus one and a half hours, rounded up to the full hour, between 8 and 18; otherwise the next working day at 10.
export function proposal(urgent: boolean, broken: boolean, now: Date, holidays: Set<string>): Proposal {
  const today = berlinDay(now);
  if (urgent) {
    const h = Math.ceil(berlinHour(now) + 1.5 + now.getMinutes() / 60);
    if (isWorking(today, holidays) && h >= 8 && h <= 18) return { day: today, hour: Math.max(h, 8), iso: berlinIso(today, Math.max(h, 8)) };
    const d = nextWorking(today, holidays);
    return { day: d, hour: 10, iso: berlinIso(d, 10) };
  }
  if (broken) {
    const d = nextWorking(today, holidays);
    return { day: d, hour: 18, iso: berlinIso(d, 18) };
  }
  let d = today;
  let n = 0;
  for (let i = 0; i < 14; i++) {
    d = plusDays(d, 1);
    if (!isWorking(d, holidays)) continue;
    n += 1;
    if (weekday(d) === 5 && n >= 2) return { day: d, hour: 18, iso: berlinIso(d, 18) };
  }
  const three = addWorking(today, 3, holidays);
  return { day: three, hour: 18, iso: berlinIso(three, 18) };
}

// "Bis morgen", "Bis Freitag" (within the coming week), otherwise "Bis 8. Januar"; urgent today: "Heute bis 11 Uhr"
export function untilLabel(p: { day: string; hour: number }, urgent: boolean, now: Date, loc: string,
  t: { morgen: string; heute: string; bis: string; uhr: string; heuteBis: string }) {
  const today = berlinDay(now);
  if (urgent && p.day === today) return t.heuteBis.replace("{h}", String(p.hour));
  const date = new Date(`${p.day}T12:00:00Z`);
  const name = p.day === plusDays(today, 1) ? t.morgen
    : p.day === today ? t.heute
    : date.getTime() - new Date(`${today}T12:00:00Z`).getTime() <= 6 * 86_400_000
      ? date.toLocaleDateString(loc, { weekday: "long", timeZone: "UTC" })
      : date.toLocaleDateString(loc, { day: "numeric", month: "long", timeZone: "UTC" });
  const base = t.bis.replace("{d}", name);
  return urgent ? `${base} ${t.uhr.replace("{h}", String(p.hour))}` : base;
}

// ---- WICH-26.2 Teil B: texts of a committed task, as in the demo (2-logik.js tagT, bisL, klapptText) ----
export type WhenT = { heute: string; morgen: string; bisKlein: string; am: string; klappt: string; klapptBis: string; uhr: string };
const hourMin = (d: Date) => {
  const p = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" }).formatToParts(d);
  return { h: Number(p.find((x) => x.type === "hour")?.value ?? 0), m: Number(p.find((x) => x.type === "minute")?.value ?? 0) };
};
// "15 Uhr", "15:30 Uhr"
export function clockLabel(iso: string, t: WhenT) {
  const { h, m } = hourMin(new Date(iso));
  return t.uhr.replace("{h}", m ? `${h}:${String(m).padStart(2, "0")}` : String(h));
}
const daysUntil = (now: Date, iso: string) =>
  Math.round((new Date(`${berlinDay(new Date(iso))}T12:00:00Z`).getTime() - new Date(`${berlinDay(now)}T12:00:00Z`).getTime()) / 86_400_000);
const dateLabel = (iso: string, loc: string) => new Date(iso).toLocaleDateString(loc, { day: "numeric", month: "long", timeZone: "Europe/Berlin" });
const weekdayLabel = (iso: string, loc: string) => new Date(iso).toLocaleDateString(loc, { weekday: "long", timeZone: "Europe/Berlin" });
// tagT: "heute", "morgen", "Montag" (within the week), otherwise "8. Januar"
export function dayWord(iso: string, now: Date, loc: string, t: WhenT) {
  const n = daysUntil(now, iso);
  return n === 0 ? t.heute : n === 1 ? t.morgen : n > 1 && n < 7 ? weekdayLabel(iso, loc) : dateLabel(iso, loc);
}
// bisL: "bis morgen, 18. Dezember", "bis heute", "bis 8. Januar"; urgent: "heute bis 15 Uhr", "morgen bis 10 Uhr"
export function untilLong(iso: string, urgent: boolean, now: Date, loc: string, t: WhenT) {
  const n = daysUntil(now, iso);
  if (urgent) return `${n ? dayWord(iso, now, loc, t) : t.heute} ${t.bisKlein.replace("{d}", clockLabel(iso, t))}`;
  if (n >= 0 && n < 7) return t.bisKlein.replace("{d}", n ? `${dayWord(iso, now, loc, t)}, ${dateLabel(iso, loc)}` : t.heute);
  return t.bisKlein.replace("{d}", dateLabel(iso, loc));
}
// klapptText: "Klappt es morgen?", "Klappt es am Montag?", urgent "Klappt es bis 15 Uhr?"
export function checkQuestion(iso: string, urgent: boolean, now: Date, loc: string, t: WhenT) {
  if (urgent) return t.klapptBis.replace("{u}", clockLabel(iso, t));
  const n = daysUntil(now, iso);
  return t.klappt.replace("{d}", n > 1 && n < 7 ? t.am.replace("{d}", weekdayLabel(iso, loc)) : dayWord(iso, now, loc, t));
}
