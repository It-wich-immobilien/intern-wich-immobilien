// Time grid of the calendar (like Google/Outlook): columns with a time axis, appointments as blocks at
// their real time and length. Overlapping appointments are placed side by side. Red line = now.
//  • Woche: 7 columns = Monday … Sunday
//  • Team-Tag: one column per person for one day (scrolls sideways when there isn't enough room)
// Colour by type of appointment (default) or by person; initials show whose appointment it is.
// Server-rendered; the "now" line is the time when the page was loaded.
import Link from "next/link";
import { Lock, Scale } from "lucide-react";
import type { Appointment } from "@/lib/onoffice/data";
import { berlinDay, berlinMinutes, shortPlace, timeOf, toneOf, type PersonStyle, type Tone } from "@/lib/onoffice/style";

export type GridColumn = {
  key: string;
  day: string; // YYYY-MM-DD
  userId?: string; // Team-Tag: only this person's appointments
  href?: string;
};

const HOUR_PX = 76; // height of one hour – big enough that a 30-minute appointment shows time + subject
const MIN_PX = 34; // short appointments (e.g. 15 min) are at least this high, shown in one line

type Placed = { a: Appointment; start: number; end: number; lane: number; lanes: number };

// side-by-side columns for overlapping appointments of one day
function placeDay(list: Appointment[]): Placed[] {
  const items = list
    .map((a) => {
      const start = berlinMinutes(a.start_at);
      // short appointments are drawn at least MIN_PX high – count them that long, so they don't cover the next one
      const minMinutes = Math.ceil((MIN_PX / HOUR_PX) * 60);
      const end = a.end_at && berlinDay(a.end_at) === berlinDay(a.start_at) ? Math.max(berlinMinutes(a.end_at), start + minMinutes) : start + 60;
      return { a, start, end, lane: 0, lanes: 1 };
    })
    .sort((x, y) => x.start - y.start || y.end - x.end);
  let group: Placed[] = [];
  let groupEnd = -1;
  const flush = () => {
    const lanesEnd: number[] = [];
    for (const it of group) {
      let lane = lanesEnd.findIndex((e) => e <= it.start);
      if (lane === -1) lane = lanesEnd.length;
      lanesEnd[lane] = it.end;
      it.lane = lane;
    }
    for (const it of group) it.lanes = lanesEnd.length;
  };
  for (const it of items) {
    if (it.start >= groupEnd && group.length) {
      flush();
      group = [];
    }
    group.push(it);
    groupEnd = Math.max(groupEnd, it.end);
  }
  if (group.length) flush();
  return items;
}

export function WeekGrid({
  columns, appointments, locale, todayKey, nowMinutes, estateName, t, colorBy = "type", persons, showInitials = false, focusUser,
}: {
  columns: GridColumn[];
  appointments: Appointment[];
  locale: string;
  todayKey: string;
  nowMinutes: number;
  estateName: Map<string, string>;
  t: { allDay: string; private: string };
  colorBy?: "type" | "person";
  persons: Map<string, PersonStyle>;
  showInitials?: boolean;
  focusUser?: string; // the filtered person (week view of one person)
}) {
  const team = columns.some((c) => c.userId);
  const inColumn = (a: Appointment, c: GridColumn) => berlinDay(a.start_at) === c.day && (!c.userId || a.user_ids.includes(c.userId));
  const toneFor = (a: Appointment, c: GridColumn): Tone => {
    if (colorBy !== "person" || a.private) return toneOf(a);
    const who = c.userId ?? focusUser ?? a.user_ids.find((u) => persons.has(u));
    return (who && persons.get(who)?.tone) || toneOf(a);
  };
  const initials = (a: Appointment) => {
    const list = a.user_ids.map((u) => persons.get(u)?.initials).filter(Boolean) as string[];
    return list.length > 3 ? `${list.slice(0, 2).join(" ")} +${list.length - 2}` : list.join(" ");
  };
  const gridCols = { gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(${team ? "9rem" : "0"}, 1fr))` };
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const timed = appointments.filter((a) => !a.all_day);
  const allDay = appointments.filter((a) => a.all_day);
  // visible hours: 7–19 by default, wider if appointments are earlier/later
  const mins = timed.map((a) => berlinMinutes(a.start_at));
  const from = Math.min(7, ...mins.map((m) => Math.floor(m / 60)));
  const to = Math.max(19, ...timed.map((a) => Math.ceil((a.end_at ? berlinMinutes(a.end_at) : berlinMinutes(a.start_at) + 60) / 60)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const height = hours.length * HOUR_PX;
  const y = (m: number) => ((m - from * 60) / 60) * HOUR_PX;

  return (
    <div className="card overflow-x-auto">
      <div style={{ minWidth: team ? `calc(3.5rem + ${columns.length} * 9rem)` : undefined }}>
      {/* column headers: day (week) or person (Team-Tag) */}
      <div className="grid border-b border-neutral-200" style={gridCols}>
        <div />
        {columns.map((c) => {
          const person = c.userId ? persons.get(c.userId) : null;
          const date = new Date(`${c.day}T12:00:00`);
          const isToday = c.day === todayKey;
          const inner = person ? (
            <>
              <p className={`mx-auto grid h-8 w-8 place-items-center rounded-full text-xs font-bold text-white ${person.tone.dot}`}>{person.initials}</p>
              <p className="mt-1 truncate text-xs font-semibold">{person.name}</p>
            </>
          ) : (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-grey">{date.toLocaleDateString(dl, { weekday: "short" })}</p>
              <p className={"mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full text-lg font-semibold " + (isToday ? "bg-brand text-white" : "")}>
                {date.getDate()}
              </p>
            </>
          );
          return c.href ? (
            <Link key={c.key} href={c.href} className="min-w-0 border-l border-neutral-200 px-2 py-2.5 text-center hover:bg-neutral-50">
              {inner}
            </Link>
          ) : (
            <div key={c.key} className="min-w-0 border-l border-neutral-200 px-2 py-2.5 text-center">
              {inner}
            </div>
          );
        })}
      </div>

      {/* all-day appointments */}
      {allDay.length > 0 && (
        <div className="grid border-b border-neutral-200 bg-neutral-50/60" style={gridCols}>
          <div className="px-1 py-1.5 text-right text-[10px] text-neutral-400">{t.allDay}</div>
          {columns.map((c) => (
            <div key={c.key} className="min-w-0 space-y-1 border-l border-neutral-200 p-1">
              {allDay
                .filter((a) => inColumn(a, c))
                .map((a) => (
                  <p key={a.id} className={`truncate rounded border-l-4 px-1.5 py-0.5 text-[11px] font-medium ${toneFor(a, c).block}`}>
                    {showInitials && initials(a) && <span className="mr-1 font-bold opacity-70">{initials(a)}</span>}
                    {a.private ? t.private : a.subject ?? a.type_label}
                  </p>
                ))}
            </div>
          ))}
        </div>
      )}

      {/* time grid */}
      <div className="grid" style={gridCols}>
        <div className="relative" style={{ height }}>
          {hours.map((h) => (
            <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-neutral-400" style={{ top: y(h * 60) }}>
              {h > from ? `${String(h).padStart(2, "0")}:00` : ""}
            </span>
          ))}
        </div>
        {columns.map((c) => {
          const placed = placeDay(timed.filter((a) => inColumn(a, c)));
          const isToday = c.day === todayKey;
          return (
            <div key={c.key} className={"relative min-w-0 border-l border-neutral-200 " + (isToday && !team ? "bg-brand/[0.03]" : "")} style={{ height }}>
              {hours.map((h) => (
                <div key={h} className="absolute inset-x-0 border-t border-neutral-100" style={{ top: y(h * 60) }} />
              ))}
              {placed.map(({ a, start, end, lane, lanes }) => {
                const tone = toneFor(a, c);
                const typeTone = toneOf(a);
                const ini = showInitials ? initials(a) : "";
                const real = y(end) - y(start) - 2;
                const h = Math.max(MIN_PX, real);
                const short = real < 44; // ≤ ~30 min: time and subject in one line
                const estate = a.estate_id ? estateName.get(a.estate_id) : null;
                return (
                  <div
                    key={a.id}
                    title={`${timeOf(a.start_at, locale)}${a.end_at ? `–${timeOf(a.end_at, locale)}` : ""} ${a.private ? t.private : a.subject ?? ""}${a.location ? ` · ${shortPlace(a.location)}` : ""}${a.user_ids.length ? ` · ${a.user_ids.map((u) => persons.get(u)?.name ?? u).join(", ")}` : ""}`}
                    className={`absolute overflow-hidden rounded-md border-l-4 px-1.5 text-[11px] leading-tight shadow-sm transition-shadow hover:z-20 hover:shadow-lg ${short ? "flex items-center py-0.5" : "py-1"} ${tone.block} ${a.status === "canceled" ? "opacity-40 line-through" : ""}`}
                    style={{ top: y(start) + 1, height: h, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                  >
                    {short ? (
                      <p className="min-w-0 truncate">
                        <span className="mr-1 font-semibold tabular-nums opacity-80">{timeOf(a.start_at, locale)}</span>
                        {typeTone.key === "notary" && <Scale className="mr-0.5 inline h-3 w-3" aria-hidden />}
                        <span className="font-medium">{a.private ? t.private : (a.subject ?? a.type_label)}</span>
                        {ini && <span className="ml-1 rounded bg-black/10 px-1 text-[10px] font-bold">{ini}</span>}
                      </p>
                    ) : (
                      <>
                    <p className="flex items-center justify-between gap-1 font-semibold tabular-nums">
                      <span className="opacity-80">{timeOf(a.start_at, locale)}</span>
                      {ini && <span className="shrink-0 rounded bg-black/10 px-1 text-[10px] font-bold">{ini}</span>}
                    </p>
                    <p className="font-medium">
                      {typeTone.key === "notary" && <Scale className="mr-0.5 inline h-3 w-3" aria-hidden />}
                      {a.private ? (
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3 w-3" aria-hidden /> {t.private}
                        </span>
                      ) : (
                        a.subject ?? a.type_label
                      )}
                    </p>
                    {h > 70 && a.location && <p className="mt-0.5 opacity-75">{shortPlace(a.location)}</p>}
                    {h > 100 && estate && <p className="mt-0.5 opacity-75">{estate}</p>}
                      </>
                    )}
                  </div>
                );
              })}
              {isToday && nowMinutes >= from * 60 && nowMinutes <= to * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: y(nowMinutes) }}>
                  <div className="relative h-0.5 bg-red-500">
                    <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-red-500" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
