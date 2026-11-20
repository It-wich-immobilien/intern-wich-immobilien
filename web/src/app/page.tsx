// / – "Mein Dashboard": start page for everyone (password + authenticator code required, see proxy.ts).
//  • Numbers: due today, overdue, open for me, open tickets
//  • "Als Nächstes": the next deadlines with a live countdown
//  • "Diese Woche": the next 7 days, day by day
//  + my onOffice appointments (notary appointments highlighted, live countdown) and my properties by status
//  (onOffice copy, WICH-3.4). Role dashboards come with 3.5.
// With "Ansicht als …" the page shows the other person's dashboard.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createClient } from "@/lib/supabase/server";
import { todayBerlin, type Priority, type Status } from "@/lib/tickets/types";
import { PriorityBadge, StatusBadge } from "@/components/tickets/Badges";
import { Countdown } from "@/components/dashboard/Countdown";
import { AlarmClock, Building2, CalendarCheck, CalendarDays, Hourglass, Inbox, LifeBuoy, Lock } from "lucide-react";
import { APPOINTMENT_FIELDS, ARCHIVED, isNotary, onofficeIdOf, onofficeState, type Appointment } from "@/lib/onoffice/data";
import { AppointmentRow } from "@/components/onoffice/AppointmentRow";

type Item = {
  id: string; key: string; title: string; status: Status; priority: Priority; due_date: string; confidential: boolean;
  reviewer: string | null;
};

export default async function DashboardPage() {
  const { t, locale } = await getMessages();
  const td = t.today;
  const tt = t.tickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");

  const roles = viewer.roles.filter((r) => r !== "everyone");
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;
  const firstName = viewer.name.split(" ")[0];
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }));
  const greeting = hour < 11 ? td.morning : hour < 18 ? td.day : td.evening;
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const date = new Date().toLocaleDateString(dl, { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" });

  const supabase = await createClient();
  const board = viewer.isAdmin && viewer.viewAdmin;
  const today = todayBerlin();
  const in7 = new Date(new Date(`${today}T12:00:00`).getTime() + 6 * 86_400_000).toLocaleDateString("sv-SE");

  let ticketQuery = supabase.from("it_tickets").select("id", { count: "exact", head: true }).neq("status", "erledigt");
  ticketQuery = board ? ticketQuery.in("series", ["WICH", "IT"]) : ticketQuery.eq("series", "IT").eq("reporter", viewer.id);
  const mine = () =>
    supabase.from("it_tickets").select("id", { count: "exact", head: true }).eq("assignee", viewer.id).neq("series", "IT").neq("status", "erledigt");

  const [, myId] = await Promise.all([onofficeState(), onofficeIdOf(viewer.id)]); // onofficeState also refreshes the copy if older than 15 min
  const now = new Date();
  const weekEnd = new Date(new Date(`${in7}T23:59:59`).getTime());
  const [{ count: openTickets }, { count: dueToday }, { count: overdue }, { count: openTasks }, { data: dated }, { data: apptData }, { data: estateRows }] = await Promise.all([
    ticketQuery,
    mine().eq("due_date", today),
    mine().lt("due_date", today),
    mine(),
    // everything with a deadline up to 7 days ahead (incl. overdue) where I am responsible or supervisor
    supabase
      .from("it_tickets")
      .select("id, key, title, status, priority, due_date, confidential, reviewer")
      .or(`assignee.eq.${viewer.id},reviewer.eq.${viewer.id}`)
      .neq("status", "erledigt")
      .not("due_date", "is", null)
      .lte("due_date", in7)
      .order("due_date")
      .limit(100),
    // my onOffice appointments today … +7 days
    myId
      ? supabase
          .from("onoffice_appointments")
          .select(APPOINTMENT_FIELDS)
          .contains("user_ids", [myId])
          .neq("status", "canceled")
          .gte("start_at", new Date(`${today}T00:00:00`).toISOString())
          .lte("start_at", weekEnd.toISOString())
          .order("start_at")
          .limit(200)
      : Promise.resolve({ data: [] }),
    // my properties (Betreuer) by status
    myId ? supabase.from("onoffice_estates").select("status").eq("user_id", myId).limit(2000) : Promise.resolve({ data: [] }),
  ]);
  const appts = (apptData ?? []) as Appointment[];
  const upcoming = appts.filter((a) => new Date(a.end_at ?? a.start_at) >= now);
  const myEstates = new Map<string, number>();
  for (const r of (estateRows ?? []) as { status: string | null }[]) {
    if (r.status === ARCHIVED) continue;
    myEstates.set(r.status ?? "–", (myEstates.get(r.status ?? "–") ?? 0) + 1);
  }
  const estateTotal = [...myEstates.values()].reduce((a, b) => a + b, 0);
  const apptDay = (a: Appointment) => new Date(a.start_at).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const items = (dated ?? []) as Item[];
  // "Als Nächstes": appointments (exact time) and deadlines (whole day), in time order
  type Next = { at: number; appt?: Appointment; task?: Item };
  const next: Next[] = [
    ...upcoming.map((a) => ({ at: new Date(a.start_at).getTime(), appt: a })),
    ...items.map((x) => ({ at: new Date(`${x.due_date}T23:59:00`).getTime() - (x.due_date < today ? 1e13 : 0), task: x })),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, 6);
  // notary appointments first in view: the next one gets its own highlight box
  const nextNotary = upcoming.find(isNotary);
  const days = Array.from({ length: 7 }, (_, i) => new Date(new Date(`${today}T12:00:00`).getTime() + i * 86_400_000).toLocaleDateString("sv-SE"));
  const overdueItems = items.filter((x) => x.due_date < today);
  const dayLabel = (d: string, i: number) =>
    i === 0 ? td.todayLabel : i === 1 ? td.tomorrowLabel : new Date(`${d}T12:00:00`).toLocaleDateString(dl, { weekday: "long" });

  const cards = [
    { key: "dueToday", Icon: CalendarCheck, value: dueToday ?? 0, href: "/aufgaben", hint: td.tasksHint, tone: dueToday ? "text-amber-800" : "" },
    { key: "overdue", Icon: AlarmClock, value: overdue ?? 0, href: "/aufgaben", hint: td.tasksHint, tone: overdue ? "text-red-700" : "" },
    { key: "waiting", Icon: Inbox, value: openTasks ?? 0, href: "/aufgaben", hint: td.openHint, tone: "" },
    { key: "tickets", Icon: LifeBuoy, value: openTickets ?? 0, href: board ? "/board" : "/tickets", hint: board ? td.ticketsBoard : td.ticketsMine, tone: "" },
  ] as const;

  const row = (x: Item, withCountdown: boolean) => (
    <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <Link href={`/tickets/${x.key}`} className="min-w-0 flex-1 text-sm hover:underline">
        <span className="mr-2 text-xs font-semibold text-neutral-500">{x.key}</span>
        {x.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 text-neutral-500" aria-hidden />}
        {x.title}
        {x.reviewer === viewer.id && <span className="ml-2 text-xs text-brand">{td.youReview}</span>}
      </Link>
      {withCountdown && (
        <span className="text-xs">
          <Countdown target={x.due_date} allDay t={td.countdown} />
        </span>
      )}
      <PriorityBadge priority={x.priority} label={tt.priorities[x.priority]} />
      <StatusBadge status={x.status} label={tt.statuses[x.status]} />
    </li>
  );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm text-neutral-500">{date}</p>
        <h1 className="mt-1 text-3xl font-bold">
          {greeting}, {firstName}
        </h1>
        {roles.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {roles.map((r) => (
              <li key={r} className="rounded-full bg-brand/10 px-3 py-1 text-sm font-medium text-brand">
                {roleName(r)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">{t.dashboard.noRoles}</p>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.key} href={c.href}>
            <div className="card h-full p-4 transition-colors hover:border-brand">
              <p className="flex items-center justify-between text-sm font-medium text-neutral-600">
                {td.cards[c.key]}
                <c.Icon className="h-5 w-5 text-neutral-400" aria-hidden />
              </p>
              <p className={`mt-2 text-3xl font-bold ${c.tone}`}>{c.value}</p>
              <p className="mt-1 text-xs text-neutral-500">{c.hint}</p>
            </div>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* Als Nächstes – with countdown */}
        <section className="card p-4 md:p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <Hourglass className="h-5 w-5 text-neutral-500" aria-hidden /> {td.next}
          </h2>
          {nextNotary && (
            <div className="mt-3 rounded-lg border border-brand/40 bg-brand/5 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">{td.nextNotary}</p>
              <p className="mt-1 text-2xl font-bold text-brand">
                <Countdown target={nextNotary.start_at} allDay={false} t={td.countdown} />
              </p>
              <ul>
                <AppointmentRow a={nextNotary} locale={locale} t={t.onoffice} />
              </ul>
            </div>
          )}
          {next.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">{td.nextEmpty}</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-200">
              {next.map((n) =>
                n.appt ? (
                  <AppointmentRow
                    key={`a${n.appt.id}`}
                    a={n.appt}
                    locale={locale}
                    t={t.onoffice}
                    right={
                      <span className="text-xs">
                        <Countdown target={n.appt.start_at} allDay={false} t={td.countdown} />
                      </span>
                    }
                  />
                ) : (
                  row(n.task!, true)
                ),
              )}
            </ul>
          )}
          {!myId && <p className="mt-3 text-xs text-amber-800">{t.onoffice.notLinked}</p>}
        </section>

        {/* Diese Woche – day by day */}
        <section className="card p-4 md:p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarDays className="h-5 w-5 text-neutral-500" aria-hidden /> {td.week}
          </h2>
          {overdueItems.length > 0 && (
            <div className="mt-3 rounded-md bg-red-50 px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-red-800">{td.cards.overdue}</p>
              <ul className="divide-y divide-red-100">{overdueItems.map((x) => row(x, true))}</ul>
            </div>
          )}
          <ol className="mt-3 space-y-3">
            {days.map((d, i) => {
              const list = items.filter((x) => x.due_date === d);
              const dayAppts = appts.filter((a) => apptDay(a) === d);
              return (
                <li key={d} className="border-l-2 border-neutral-200 pl-3">
                  <p className={"text-sm font-medium " + (i === 0 ? "text-brand" : "text-neutral-700")}>
                    {dayLabel(d, i)}{" "}
                    <span className="font-normal text-neutral-400">
                      {new Date(`${d}T12:00:00`).toLocaleDateString(dl, { day: "numeric", month: "short" })}
                    </span>
                  </p>
                  {list.length === 0 && dayAppts.length === 0 ? (
                    <p className="text-xs text-neutral-400">–</p>
                  ) : (
                    <ul className="divide-y divide-neutral-100">
                      {dayAppts.map((a) => (
                        <AppointmentRow key={`w${a.id}`} a={a} locale={locale} t={t.onoffice} />
                      ))}
                      {list.map((x) => row(x, false))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      {myId && (
        <section className="card p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <Building2 className="h-5 w-5 text-neutral-500" aria-hidden /> {td.myEstates}
            </h2>
            <Link href={`/objekte?betreuer=${myId}`} className="text-sm text-brand hover:underline">
              {td.allMyEstates.replace("{n}", String(estateTotal))} →
            </Link>
          </div>
          {estateTotal === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">{td.noEstates}</p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-2">
              {[...myEstates].sort((a, b) => b[1] - a[1]).map(([st, n]) => (
                <li key={st}>
                  <Link
                    href={`/objekte?betreuer=${myId}&status=${encodeURIComponent(st)}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm hover:border-brand"
                  >
                    <span className="font-semibold">{n}</span> {st}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
