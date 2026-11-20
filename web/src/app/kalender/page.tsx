// /kalender – team calendar from onOffice (copy, refreshed every 15 min). Read only.
//  • Woche (default on computer): 7 day columns with time axis, coloured blocks by type, "now" line
//  • Liste (default on phone): day by day
// Filters: person (default: me) and type. Navigation week by week. Private appointments of others: "Privat".
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, List } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { APPOINTMENT_FIELDS, onofficeIdOf, onofficeState, onofficeUsers, type Appointment } from "@/lib/onoffice/data";
import { berlinDay, berlinMinutes } from "@/lib/onoffice/style";
import { AppointmentRow } from "@/components/onoffice/AppointmentRow";
import { WeekGrid } from "@/components/onoffice/WeekGrid";
import { SyncNote } from "@/components/onoffice/SyncNote";

const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00`).getTime() + n * 86400000).toLocaleDateString("sv-SE");
const mondayOf = (d: string) => {
  const wd = (new Date(`${d}T12:00:00`).getDay() + 6) % 7; // 0 = Monday
  return addDays(d, -wd);
};

type Params = { person?: string; art?: string; ansicht?: string; woche?: string; tag?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { t, locale } = await getMessages();
  const to = t.onoffice;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const p = await searchParams;
  const [state, users, myId] = await Promise.all([onofficeState(), onofficeUsers(), onofficeIdOf(viewer.id)]);
  const person = p.person === "alle" ? "" : (p.person ?? myId ?? "");
  const art = (p.art ?? "").slice(0, 80);
  const view = p.ansicht === "liste" ? "liste" : "woche";
  const todayKey = berlinDay(new Date().toISOString());
  const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const monday = mondayOf(isDate(p.woche) ? p.woche! : isDate(p.tag) ? p.tag! : todayKey);
  const listStart = isDate(p.tag) ? p.tag! : todayKey;
  const rangeStart = view === "woche" ? monday : listStart;
  const rangeDays = view === "woche" ? 7 : 14;

  const supabase = await createClient();
  const startIso = new Date(`${rangeStart}T00:00:00`).toISOString();
  const endIso = new Date(`${addDays(rangeStart, rangeDays)}T00:00:00`).toISOString();
  let q = supabase.from("onoffice_appointments").select(APPOINTMENT_FIELDS).gte("start_at", startIso).lt("start_at", endIso).order("start_at").limit(1000);
  if (person) q = q.contains("user_ids", [person]);
  if (art) q = q.eq("type_label", art);
  const [{ data }, { data: typeRows }] = await Promise.all([
    q,
    supabase.from("onoffice_appointments").select("type_label").not("type_label", "is", null).limit(2000),
  ]);
  const list = (data ?? []) as Appointment[];
  const types = [...new Set(((typeRows ?? []) as { type_label: string }[]).map((r) => r.type_label))].sort();
  const people = new Map(users.map((u) => [u.id, u.name ?? u.username ?? u.id]));
  const estateIds = [...new Set(list.map((a) => a.estate_id).filter(Boolean))] as string[];
  const { data: estates } = estateIds.length
    ? await supabase.from("onoffice_estates").select("id, objektnr, title").in("id", estateIds)
    : { data: [] };
  const estateName = new Map(
    ((estates ?? []) as { id: string; objektnr: string | null; title: string | null }[]).map((e) => [e.id, [e.objektnr, e.title].filter(Boolean).join(" · ")]),
  );

  const dl = locale === "de" ? "de-DE" : "en-GB";
  const keep = (extra: Record<string, string>) => {
    const sp = new URLSearchParams();
    if (p.person) sp.set("person", p.person);
    if (art) sp.set("art", art);
    for (const [k, v] of Object.entries(extra)) if (v) sp.set(k, v);
    return `/kalender?${sp.toString()}`;
  };
  const weekLabel = `${new Date(`${monday}T12:00:00`).toLocaleDateString(dl, { day: "numeric", month: "short" })} – ${new Date(
    `${addDays(monday, 6)}T12:00:00`,
  ).toLocaleDateString(dl, { day: "numeric", month: "short", year: "numeric" })}`;
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDay = new Map<string, Appointment[]>();
  for (const a of list) byDay.set(berlinDay(a.start_at), [...(byDay.get(berlinDay(a.start_at)) ?? []), a]);
  const legend = [
    { cls: "bg-brand", label: to.legend.notary },
    { cls: "bg-sky-500", label: to.legend.viewing },
    { cls: "bg-amber-500", label: to.legend.valuation },
    { cls: "bg-green-600", label: to.legend.handover },
    { cls: "bg-neutral-400", label: to.legend.private },
    { cls: "bg-brand-grey", label: to.legend.other },
  ];

  const listView = (
    <div className="space-y-4">
      {list.length === 0 ? (
        <p className="card p-6 text-sm text-neutral-500">{to.noAppointments}</p>
      ) : (
        [...byDay].map(([d, items]) => (
          <section key={d} className="card p-4 md:p-5">
            <h2 className="flex items-baseline gap-2">
              <span className={"text-lg font-semibold " + (d === todayKey ? "text-brand" : "")}>
                {new Date(`${d}T12:00:00`).toLocaleDateString(dl, { weekday: "long" })}
              </span>
              <span className="text-sm text-neutral-500">{new Date(`${d}T12:00:00`).toLocaleDateString(dl, { day: "numeric", month: "long" })}</span>
              {d === todayKey && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">{t.today.todayLabel}</span>}
            </h2>
            <ul className="mt-2 divide-y divide-neutral-100">
              {items.map((a) => (
                <AppointmentRow key={a.id} a={a} people={people} estate={a.estate_id ? estateName.get(a.estate_id) : null} locale={locale} t={to} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <CalendarDays className="h-6 w-6 text-brand" aria-hidden /> {to.calendarTitle}
          </h1>
          <p className="text-sm text-neutral-600">{to.calendarIntro}</p>
        </div>
        <div className="hidden items-center rounded-lg border border-neutral-200 p-0.5 md:flex">
          <Link href={keep({ ansicht: "woche", woche: monday })} className={"btn px-3 py-1.5 " + (view === "woche" ? "bg-brand/10 text-brand" : "btn-ghost")}>
            <LayoutGrid className="h-4 w-4" aria-hidden /> {to.weekView}
          </Link>
          <Link href={keep({ ansicht: "liste" })} className={"btn px-3 py-1.5 " + (view === "liste" ? "bg-brand/10 text-brand" : "btn-ghost")}>
            <List className="h-4 w-4" aria-hidden /> {to.listView}
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="ansicht" value={view} />
          {view === "woche" && <input type="hidden" name="woche" value={monday} />}
          <label className="text-xs text-neutral-500">
            {to.person}
            <select name="person" defaultValue={person || "alle"} className="field mt-1 block py-1.5">
              <option value="alle">{to.everyone}</option>
              {users.filter((u) => u.active).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name ?? u.username}
                  {u.id === myId ? ` (${to.me})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-neutral-500">
            {to.type}
            <select name="art" defaultValue={art} className="field mt-1 block py-1.5">
              <option value="">{to.allTypes}</option>
              {types.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary">
            {to.filter}
          </button>
        </form>

        {view === "woche" && (
          <div className="hidden items-center gap-1 md:flex">
            <Link href={keep({ ansicht: "woche", woche: addDays(monday, -7) })} className="btn btn-secondary px-2" aria-label={to.prevWeek}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
            <Link href={keep({ ansicht: "woche" })} className="btn btn-secondary">
              {t.today.todayLabel}
            </Link>
            <Link href={keep({ ansicht: "woche", woche: addDays(monday, 7) })} className="btn btn-secondary px-2" aria-label={to.nextWeek}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
            <span className="ml-2 text-sm font-semibold">{weekLabel}</span>
          </div>
        )}
      </div>
      {!myId && <p className="text-xs text-amber-800">{to.notLinked}</p>}

      {view === "woche" ? (
        <>
          <div className="hidden md:block">
            <WeekGrid days={weekDays} appointments={list} locale={locale} todayKey={todayKey} nowMinutes={berlinMinutes(new Date().toISOString())} estateName={estateName} t={to} />
          </div>
          <div className="md:hidden">{listView}</div>
        </>
      ) : (
        listView
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
          {legend.map((l) => (
            <li key={l.label} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${l.cls}`} aria-hidden /> {l.label}
            </li>
          ))}
        </ul>
        <SyncNote state={state} t={to} locale={locale} />
      </div>
    </div>
  );
}
