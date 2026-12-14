// / – "Mein Dashboard": start page for everyone (password + authenticator code required, see proxy.ts).
//  • Header with a one-line summary of the day
//  • Numbers: due today, overdue, open for me, open tickets
//  • "Heute": timeline of my appointments (onOffice) and today's deadlines – "Jetzt", countdown to the next
//  • Notary card: ALL my notary appointments of the next day that has any, countdown to the first
//    (a running one shows "läuft jetzt"), "+n weitere diese Woche" → calendar filtered to notary appointments
//  • Meine Notizen: quick notes only I see, optional reminder (bell), "Als Aufgabe"
//  • Vertrieb (roles Verkauf, Akquise, Geschäftsführung): team pipeline, viewings, activity, quiet properties, tasks
//  • Backoffice (roles Organisation, Geschäftsführung): missing documents, notary appointments, deadlines, tasks
//  • Marketing (roles Marketing, Geschäftsführung): exposé check (photos, texts, homepage), portal inquiries, new properties
//  • "Diese Woche": 7 day tiles with coloured dots per type, then "Nächste Tage"
//  • My properties by status (onOffice)
// With "Ansicht als …" the page shows the other person's dashboard.
import Link from "next/link";
import { RememberList } from "@/components/shell/RememberList";
import { redirect } from "next/navigation";
import { AlarmClock, Building2, CalendarCheck, CalendarDays, ChevronRight, Inbox, LifeBuoy, Lock, MapPin, Scale, Sun } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createClient } from "@/lib/supabase/server";
import { todayBerlin, type Priority, type Status } from "@/lib/tickets/types";
import { PriorityBadge, StatusBadge } from "@/components/tickets/Badges";
import { Countdown } from "@/components/dashboard/Countdown";
import { APPOINTMENT_FIELDS, ARCHIVED, onofficeIdOf, onofficeState, onofficeUsers, type Appointment } from "@/lib/onoffice/data";
import { SalesBoard } from "@/components/dashboard/SalesBoard";
import { BackofficeBoard } from "@/components/dashboard/BackofficeBoard";
import { MarketingBoard } from "@/components/dashboard/MarketingBoard";
import { NotesCard, type Note } from "@/components/dashboard/NotesCard";
import { MorgenCheckListe } from "@/components/admin/MorgenCheck";
import { ladeMorgenCheck } from "@/lib/admin/morgenCheck";

const SALES_ROLES = ["sales", "akquise", "management"];
const OFFICE_ROLES = ["office", "management"];
const MARKETING_ROLES = ["marketing", "management"];
import { berlinDay, shortPlace, timeOf, toneOf } from "@/lib/onoffice/style";
import { AppointmentRow } from "@/components/onoffice/AppointmentRow";

type Item = { id: string; key: string; title: string; status: Status; priority: Priority; due_date: string; confidential: boolean; reviewer: string | null };
const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00`).getTime() + n * 86400000).toLocaleDateString("sv-SE");

export default async function DashboardPage() {
  const { t, locale } = await getMessages();
  const td = t.today;
  const tt = t.tickets;
  const to = t.onoffice;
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
  const in7 = addDays(today, 6);
  const now = new Date();
  const [, myId, users] = await Promise.all([onofficeState(), onofficeIdOf(viewer.id), onofficeUsers()]); // onofficeState also refreshes the copy if older than 15 min
  const showSales = viewer.roles.some((r) => SALES_ROLES.includes(r));
  const showOffice = viewer.roles.some((r) => OFFICE_ROLES.includes(r));
  const showMarketing = viewer.roles.some((r) => MARKETING_ROLES.includes(r));

  let ticketQuery = supabase.from("it_tickets").select("id", { count: "exact", head: true }).neq("status", "erledigt");
  ticketQuery = board ? ticketQuery.in("series", ["WICH", "IT", "BUG"]) : ticketQuery.in("series", ["IT", "BUG"]).eq("reporter", viewer.id);
  // "Open for me" (M4d, Niclas 14.12.2026: "0 offen", although a marketing task waited for him): everything that waits
  // for me – tasks assigned to me, AI team tasks waiting for my approval (route_approver), tickets waiting for my review.
  const mine = () =>
    supabase
      .from("it_tickets")
      .select("id", { count: "exact", head: true })
      .neq("series", "IT")
      .neq("status", "erledigt")
      .is("deleted_at", null)
      .or(
        `assignee.eq.${viewer.id},and(route_step.eq.freigabe,route_approver.eq.${viewer.id},route_waiting.is.null),and(status.eq.pruefung,reviewer.eq.${viewer.id})`,
      );

  const [{ count: openTickets }, { count: dueToday }, { count: overdue }, { count: openTasks }, { data: dated }, { data: apptData }, { data: notaryData }, { data: estateRows }] =
    await Promise.all([
      ticketQuery,
      mine().eq("due_date", today),
      mine().lt("due_date", today),
      mine(),
      supabase
        .from("it_tickets")
        .select("id, key, title, status, priority, due_date, confidential, reviewer")
        .or(`assignee.eq.${viewer.id},reviewer.eq.${viewer.id}`)
        .neq("status", "erledigt")
        .not("due_date", "is", null)
        .lte("due_date", in7)
        .order("due_date")
        .limit(100),
      myId
        ? supabase
            .from("onoffice_appointments")
            .select(APPOINTMENT_FIELDS)
            .contains("user_ids", [myId])
            .neq("status", "canceled")
            .gte("start_at", new Date(`${today}T00:00:00`).toISOString())
            .lt("start_at", new Date(`${addDays(today, 7)}T00:00:00`).toISOString())
            .order("start_at")
            .limit(300)
        : Promise.resolve({ data: [] }),
      myId
        ? supabase
            .from("onoffice_appointments")
            .select(APPOINTMENT_FIELDS)
            .contains("user_ids", [myId])
            .neq("status", "canceled")
            .ilike("type_label", "%notar%")
            .gte("start_at", new Date(now.getTime() - 12 * 3600000).toISOString()) // also the one running right now
            .order("start_at")
            .limit(40)
        : Promise.resolve({ data: [] }),
      myId ? supabase.from("onoffice_estates").select("status").eq("user_id", myId).limit(2000) : Promise.resolve({ data: [] }),
    ]);

  // my own notes (never those of a person shown with "Ansicht als")
  const { data: noteData } = viewer.actingAs
    ? { data: [] }
    : await supabase
        .from("user_notes")
        .select("id, title, body, remind_at, reminded_at, created_at, updated_at, color")
        .order("created_at", { ascending: false })
        .limit(40);
  const notes = (noteData ?? []) as Note[];
  const items = (dated ?? []) as Item[];
  const appts = (apptData ?? []) as Appointment[];
  // notary: next day with notary appointments (still running ones count), all of that day, the rest of the week
  const notaryAll = ((notaryData ?? []) as Appointment[]).filter((a) => new Date(a.end_at ?? new Date(new Date(a.start_at).getTime() + 3600000).toISOString()) > now);
  const notaryDay = notaryAll[0] ? berlinDay(notaryAll[0].start_at) : null;
  const notaryList = notaryAll.filter((a) => berlinDay(a.start_at) === notaryDay);
  const notaryMore = notaryDay ? notaryAll.filter((a) => berlinDay(a.start_at) > notaryDay && berlinDay(a.start_at) <= addDays(today, 6)).length : 0;
  const notary = notaryList[0] ?? null;
  const todayAppts = appts.filter((a) => berlinDay(a.start_at) === today);
  const todayTasks = items.filter((x) => x.due_date <= today);
  const nextUp = todayAppts.find((a) => new Date(a.start_at) > now);
  const myEstates = new Map<string, number>();
  for (const r of (estateRows ?? []) as { status: string | null }[]) {
    if (r.status === ARCHIVED) continue;
    myEstates.set(r.status ?? "–", (myEstates.get(r.status ?? "–") ?? 0) + 1);
  }
  const estateTotal = [...myEstates.values()].reduce((a, b) => a + b, 0);

  // Summary sentence: "Heute: 4 Termine, 1 Aufgabe fällig"
  const parts = [
    todayAppts.length ? td.sumAppts.replace("{n}", String(todayAppts.length)) : null,
    todayTasks.length ? td.sumTasks.replace("{n}", String(todayTasks.length)) : null,
  ].filter(Boolean);
  const summary = parts.length ? `${td.sumToday} ${parts.join(", ")}.` : td.sumFree;

  const cards = [
    { key: "dueToday", Icon: CalendarCheck, value: dueToday ?? 0, href: "/aufgaben", hint: td.tasksHint, tone: dueToday ? "text-amber-800" : "", bar: "bg-amber-500" },
    { key: "overdue", Icon: AlarmClock, value: overdue ?? 0, href: "/aufgaben", hint: td.tasksHint, tone: overdue ? "text-red-700" : "", bar: "bg-red-500" },
    { key: "waiting", Icon: Inbox, value: openTasks ?? 0, href: "/aufgaben", hint: td.openHint, tone: "", bar: "bg-brand" },
    { key: "tickets", Icon: LifeBuoy, value: openTickets ?? 0, href: board ? "/board" : "/tickets", hint: board ? td.ticketsBoard : td.ticketsMine, tone: "", bar: "bg-brand-grey" },
  ] as const;

  // Week strip: today + 6 days
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  type Later = { at: number; day: string; a?: Appointment; x?: Item };
  const later: Later[] = [
    ...appts.filter((a) => berlinDay(a.start_at) > today).map((a) => ({ at: new Date(a.start_at).getTime(), day: berlinDay(a.start_at), a })),
    ...items.filter((x) => x.due_date > today).map((x) => ({ at: new Date(`${x.due_date}T23:00:00`).getTime(), day: x.due_date, x })),
  ]
    .sort((p, q) => p.at - q.at)
    .slice(0, 6);
  const dayName = (d: string) =>
    d === today ? td.todayLabel : d === addDays(today, 1) ? td.tomorrowLabel : new Date(`${d}T12:00:00`).toLocaleDateString(dl, { weekday: "long" });

  const taskRow = (x: Item) => (
    <Link href={`/tickets/${x.key}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm hover:underline">
      <span className="text-xs font-semibold text-neutral-500">{x.key}</span>
      {x.confidential && <Lock className="h-3.5 w-3.5 text-neutral-500" aria-hidden />}
      <span className="font-medium">{x.title}</span>
      {x.reviewer === viewer.id && <span className="text-xs text-brand">{td.youReview}</span>}
    </Link>
  );

  // morning check card: only for admins viewing their own dashboard (0085)
  const morgen = viewer.isAdmin && !viewer.actingAs ? await ladeMorgenCheck() : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <RememberList />
      {/* ---------- header ---------- */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-grey">{date}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-neutral-600">{summary}</p>
        </div>
        {roles.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {roles.map((r) => (
              <li key={r} className="rounded-full border border-brand/30 bg-brand/5 px-3 py-1 text-xs font-semibold text-brand">
                {roleName(r)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-600">{t.dashboard.noRoles}</p>
        )}
      </section>

      {/* ---------- morning check (admins who switched it on under Admin › Morning check) ---------- */}
      {morgen?.abo && <MorgenCheckListe checks={morgen.checks} t={t} locale={locale} kompakt />}

      {/* ---------- numbers ---------- */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.key} href={c.href} className="card group relative overflow-hidden p-4 transition-shadow hover:shadow-md">
            <span className={`absolute inset-y-0 left-0 w-1 ${c.bar}`} aria-hidden />
            <p className="flex items-center justify-between text-sm font-medium text-neutral-600">
              {td.cards[c.key]}
              <c.Icon className="h-5 w-5 text-neutral-300 transition-colors group-hover:text-brand" aria-hidden />
            </p>
            <p className={`mt-1 text-3xl font-bold tabular-nums ${c.tone}`}>{c.value}</p>
            <p className="mt-0.5 text-xs text-neutral-500">{c.hint}</p>
          </Link>
        ))}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* ---------- today: timeline ---------- */}
        <section className="card p-5 md:p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Sun className="h-5 w-5 text-amber-500" aria-hidden /> {td.todayLabel}
            </h2>
            {myId && (
              <Link href="/kalender" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                {to.calendarTitle} <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
          </div>

          {todayTasks.length > 0 && (
            <ul className="mt-4 space-y-2">
              {todayTasks.map((x) => (
                <li
                  key={x.id}
                  className={
                    "flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 " +
                    (x.due_date < today ? "border-red-200 bg-red-50" : "border-amber-300/60 bg-amber-50")
                  }
                >
                  {taskRow(x)}
                  <span className="text-xs">
                    <Countdown target={x.due_date} allDay t={td.countdown} />
                  </span>
                  <PriorityBadge priority={x.priority} label={tt.priorities[x.priority]} />
                </li>
              ))}
            </ul>
          )}

          {todayAppts.length === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500">
              {myId ? td.noApptsToday : to.notLinked}
            </p>
          ) : (
            <ol className="relative mt-5 space-y-1 border-l-2 border-neutral-200 pl-6">
              {todayAppts.map((a) => {
                const start = new Date(a.start_at);
                const end = a.end_at ? new Date(a.end_at) : new Date(start.getTime() + 3600000);
                const running = start <= now && end > now;
                const done = end <= now;
                const isNext = nextUp?.id === a.id;
                const tone = toneOf(a);
                return (
                  <li key={a.id} className={"relative rounded-xl px-3 py-2.5 transition-colors " + (running ? "bg-green-50 ring-1 ring-green-600/30" : isNext ? "bg-brand/5" : "") + (done ? " opacity-50" : "")}>
                    <span
                      className={
                        "absolute -left-[33px] top-4 h-3.5 w-3.5 rounded-full border-2 border-white shadow " +
                        (running ? "bg-green-600" : done ? "bg-neutral-300" : tone.dot)
                      }
                      aria-hidden
                    />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold tabular-nums text-neutral-700">
                          {a.all_day ? to.allDay : `${timeOf(a.start_at, locale)}${a.end_at ? ` – ${timeOf(a.end_at, locale)}` : ""}`}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 font-medium">
                          {a.private ? (
                            <span className="inline-flex items-center gap-1 text-neutral-500">
                              <Lock className="h-3.5 w-3.5" aria-hidden /> {to.private}
                            </span>
                          ) : (
                            a.subject || a.type_label
                          )}
                          {tone.key === "notary" && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-semibold text-white">
                              <Scale className="h-3 w-3" aria-hidden /> {a.type_label}
                            </span>
                          )}
                        </p>
                        {a.location && !a.private && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-neutral-500">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden /> {shortPlace(a.location)}
                          </p>
                        )}
                      </div>
                      {(running || isNext) && (
                        <span className="text-xs">
                          <Countdown target={a.start_at} end={a.end_at} allDay={false} t={td.countdown} />
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="space-y-6">
          {/* ---------- notary appointments (next day with any) ---------- */}
          {notary && (
            <section className="relative overflow-hidden rounded-xl bg-linear-to-br from-brand to-brand-dark p-5 text-white shadow-md">
              <Scale className="absolute -right-4 -top-4 h-28 w-28 text-white/10" aria-hidden />
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">
                {notaryList.length > 1 ? td.notaryDay.replace("{n}", String(notaryList.length)) : td.nextNotary}
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums">
                <Countdown target={notary.start_at} end={notary.end_at} allDay={false} t={td.countdownLight} />
              </p>
              <p className="mt-1 text-sm text-white/85">
                {new Date(notary.start_at).toLocaleDateString(dl, { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" })}
              </p>
              <ul className="mt-3 space-y-2">
                {notaryList.map((a) => {
                  const running = new Date(a.start_at) <= now;
                  return (
                    <li key={a.id} className={"rounded-lg px-3 py-2 " + (running ? "bg-white/20 ring-1 ring-white/40" : "bg-white/10")}>
                      <p className="flex items-baseline justify-between gap-2 text-sm">
                        <b className="tabular-nums">
                          {timeOf(a.start_at, locale)}
                          {a.end_at ? ` – ${timeOf(a.end_at, locale)}` : ""}
                        </b>
                        {running && <span className="text-[11px] font-semibold uppercase">{td.countdownLight.running}</span>}
                      </p>
                      <p className="font-semibold">
                        {a.private ? (
                          to.private
                        ) : a.estate_id ? (
                          <Link href={`/objekte/${a.estate_id}`} className="hover:underline">
                            {a.subject || a.type_label}
                          </Link>
                        ) : (
                          a.subject || a.type_label
                        )}
                      </p>
                      {a.location && !a.private && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-white/85">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden /> {shortPlace(a.location)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              {notaryMore > 0 && (
                <Link
                  href={`/kalender?ansicht=liste&art=${encodeURIComponent(notary.type_label ?? "")}`}
                  className="mt-3 inline-block text-sm font-semibold text-white underline-offset-2 hover:underline"
                >
                  {td.notaryMore.replace("{n}", String(notaryMore))} →
                </Link>
              )}
            </section>
          )}

          {/* ---------- my notes ---------- */}
          {!viewer.actingAs && <NotesCard notes={notes} t={td.notes} locale={locale} />}

          {/* ---------- this week ---------- */}
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <CalendarDays className="h-5 w-5 text-neutral-500" aria-hidden /> {td.week}
              </h2>
              <Link href="/kalender" className="text-xs font-medium text-brand hover:underline">
                {to.weekView} →
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1.5">
              {week.map((d) => {
                const dayAppts = appts.filter((a) => berlinDay(a.start_at) === d);
                const dayTasks = items.filter((x) => x.due_date === d);
                const n = dayAppts.length + dayTasks.length;
                const isToday = d === today;
                const dt = new Date(`${d}T12:00:00`);
                return (
                  <Link
                    key={d}
                    href={`/kalender?ansicht=liste&tag=${d}`}
                    className={
                      "flex flex-col items-center rounded-lg border px-1 py-2 text-center transition-colors " +
                      (isToday ? "border-brand bg-brand text-white" : "border-neutral-200 hover:border-brand")
                    }
                  >
                    <span className={"text-[10px] font-semibold uppercase tracking-wider " + (isToday ? "text-white/80" : "text-brand-grey")}>
                      {dt.toLocaleDateString(dl, { weekday: "short" })}
                    </span>
                    <span className="text-lg font-bold leading-tight">{dt.getDate()}</span>
                    <span className="mt-1 flex h-2 flex-wrap justify-center gap-0.5">
                      {dayAppts.slice(0, 4).map((a) => (
                        <span key={a.id} className={`h-1.5 w-1.5 rounded-full ${isToday ? "bg-white" : toneOf(a).dot}`} />
                      ))}
                      {dayTasks.slice(0, 2).map((x) => (
                        <span key={x.id} className={`h-1.5 w-1.5 rounded-full ${isToday ? "bg-white/70" : "bg-amber-500"}`} />
                      ))}
                    </span>
                    <span className={"mt-1 text-[10px] " + (isToday ? "text-white/80" : "text-neutral-400")}>{n || "–"}</span>
                  </Link>
                );
              })}
            </div>

            <h3 className="label-sm mt-5">{td.nextDays}</h3>
            {later.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-500">{td.nextEmpty}</p>
            ) : (
              <ul className="mt-1 divide-y divide-neutral-100">
                {later.map((n, i) =>
                  n.a ? (
                    <AppointmentRow
                      key={`a${n.a.id}`}
                      a={n.a}
                      locale={locale}
                      t={to}
                      compact
                      right={<span className="font-medium text-neutral-500">{dayName(n.day)}</span>}
                    />
                  ) : (
                    <li key={`t${i}`} className="relative flex items-center gap-3 py-2.5 pl-3">
                      <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-amber-500" aria-hidden />
                      {taskRow(n.x!)}
                      <span className="text-xs font-medium text-neutral-500">{dayName(n.day)}</span>
                      <StatusBadge status={n.x!.status} label={tt.statuses[n.x!.status]} />
                    </li>
                  ),
                )}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* ---------- my properties ---------- */}
      {myId && (
        <section className="card p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <Building2 className="h-5 w-5 text-neutral-500" aria-hidden /> {td.myEstates}
            </h2>
            <Link href={`/objekte?betreuer=${myId}`} className="text-sm font-medium text-brand hover:underline">
              {td.allMyEstates.replace("{n}", String(estateTotal))} →
            </Link>
          </div>
          {estateTotal === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">{td.noEstates}</p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {[...myEstates]
                .sort((a, b) => b[1] - a[1])
                .map(([st, n]) => (
                  <li key={st}>
                    <Link
                      href={`/objekte?betreuer=${myId}&status=${encodeURIComponent(st)}`}
                      className="block rounded-lg border border-neutral-200 p-3 transition-colors hover:border-brand"
                    >
                      <p className="text-2xl font-bold tabular-nums">{n}</p>
                      <p className="mt-0.5 text-xs text-neutral-600">{st}</p>
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </section>
      )}

      {/* ---------- Vertrieb (3.5) ---------- */}
      {showSales && <SalesBoard myId={myId} users={users} t={t} locale={locale} />}

      {/* ---------- Backoffice (3.5) ---------- */}
      {showOffice && <BackofficeBoard users={users} t={t} locale={locale} />}

      {/* ---------- Marketing (3.5) ---------- */}
      {showMarketing && <MarketingBoard users={users} t={t} />}
    </div>
  );
}
