// "Vertrieb" section of the dashboard (WICH-3.5) – for the roles Verkauf, Akquise, Geschäftsführung.
// The whole team is visible; everything that is mine is marked ("Meine" / my initials in brand colour).
//  • Pipeline: properties per status – all and mine
//  • Viewings & notary appointments of the next 14 days (team)
//  • Activity of the last 7 days (Maklerbuch, all properties) – by type and the newest entries
//  • Properties in active marketing without any activity for 14 days ("hier mal nachfassen")
//  • Open onOffice tasks by due date
// No customer names on the dashboard – details are on the property page.
import Link from "next/link";
import { Activity as ActivityIcon, BellRing, CalendarDays, ClipboardList, Filter, TrendingUp } from "lucide-react";
import type { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { APPOINTMENT_FIELDS, ARCHIVED, type Appointment, type OnOfficeUser } from "@/lib/onoffice/data";
import { berlinDay, findPerson, personStyles, timeOf, toneOf } from "@/lib/onoffice/style";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { isMe, openTasks, recentActivity, type Activity, type OpenTask } from "@/lib/onoffice/sales";

type M = Awaited<ReturnType<typeof getMessages>>["t"];
type EstateLite = { id: string; objektnr: string | null; title: string | null; status: string | null; user_id: string | null };

export async function SalesBoard({ myId, users, t, locale }: { myId: string | null; users: OnOfficeUser[]; t: M; locale: string }) {
  const ts = t.today.sales;
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const supabase = await createClient();
  const me = users.find((u) => u.id === myId) ?? null;
  const persons = personStyles(users);
  const now = new Date();

  const [{ data: estateData }, { data: apptData }, act7, act14, tasks] = await Promise.all([
    supabase.from("onoffice_estates").select("id, objektnr, title, status, user_id").limit(5000),
    supabase
      .from("onoffice_appointments")
      .select(APPOINTMENT_FIELDS)
      .neq("status", "canceled")
      .gte("start_at", now.toISOString())
      .lt("start_at", new Date(now.getTime() + 14 * 86400000).toISOString())
      .order("start_at")
      .limit(500),
    onofficeConfigured() ? recentActivity(7).catch(() => null) : Promise.resolve(null),
    onofficeConfigured() ? recentActivity(14).catch(() => null) : Promise.resolve(null),
    onofficeConfigured() ? openTasks().catch(() => null) : Promise.resolve(null),
  ]);
  const estates = ((estateData ?? []) as EstateLite[]).filter((e) => e.status !== ARCHIVED);
  const byId = new Map(estates.map((e) => [e.id, e]));
  const mineEstate = (id: string) => !!myId && byId.get(id)?.user_id === myId;
  const label = (id: string) => {
    const e = byId.get(id);
    return e ? `${e.objektnr ?? `#${id}`}${e.title ? ` · ${e.title}` : ""}` : `#${id}`;
  };

  // pipeline
  const pipe = new Map<string, { all: number; mine: number }>();
  for (const e of estates) {
    const k = e.status ?? "–";
    const v = pipe.get(k) ?? { all: 0, mine: 0 };
    v.all++;
    if (myId && e.user_id === myId) v.mine++;
    pipe.set(k, v);
  }
  const pipeline = [...pipe].sort((a, b) => b[1].all - a[1].all);

  // viewings & notary appointments, next 14 days
  const keyAppts = ((apptData ?? []) as Appointment[]).filter((a) => !a.private && ["viewing", "notary"].includes(toneOf(a).key)).slice(0, 12);
  const viewings = ((apptData ?? []) as Appointment[]).filter((a) => !a.private && toneOf(a).key === "viewing").length;
  const notaries = ((apptData ?? []) as Appointment[]).filter((a) => !a.private && toneOf(a).key === "notary").length;

  // activity
  const kinds = new Map<string, { all: number; mine: number }>();
  for (const a of act7 ?? []) {
    const k = a.kind || "–";
    const v = kinds.get(k) ?? { all: 0, mine: 0 };
    v.all++;
    if (isMe(a.user, me) || a.estateIds.some(mineEstate)) v.mine++;
    kinds.set(k, v);
  }
  const latest = (act7 ?? []).filter((a) => a.estateIds.length).slice(0, 8);

  // quiet: active marketing, no activity for 14 days
  const active14 = new Set((act14 ?? []).flatMap((a) => a.estateIds));
  const quiet = act14
    ? estates
        .filter((e) => /aktive vermarktung/i.test(e.status ?? "") && !active14.has(e.id))
        .sort((a, b) => Number(mineEstate(b.id)) - Number(mineEstate(a.id)))
    : null;

  // tasks
  const today = berlinDay(now.toISOString());
  const taskList = (tasks ?? []).slice(0, 10);
  const overdue = (tasks ?? []).filter((k) => k.deadline && k.deadline.slice(0, 10) < today).length;
  const myTasks = (tasks ?? []).filter((k) => isMe(k.responsible, me)).length;

  const Mine = () => <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">{ts.mine}</span>;
  const Unavailable = () => <p className="mt-2 text-sm text-amber-800">{ts.unavailable}</p>;
  const Initials = ({ ids }: { ids: string[] }) => (
    <span className="flex shrink-0 gap-0.5">
      {ids.map((u) => persons.get(u)).filter(Boolean).slice(0, 3).map((p) => (
        <span key={p!.initials} className={`grid h-5 w-5 place-items-center rounded-full text-[9px] font-bold text-white ${p!.tone.dot}`} title={p!.name}>
          {p!.initials}
        </span>
      ))}
    </span>
  );

  // a colleague written as text in onOffice ("Niclas", "hbruetting") → badge in their calendar colour
  const ByText = ({ text }: { text: string }) => {
    const p = findPerson(persons, text);
    return p ? (
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${p.tone.dot}`} title={p.name}>
        {p.initials}
      </span>
    ) : (
      <span className="shrink-0 text-xs text-neutral-400">{text}</span>
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <TrendingUp className="h-5 w-5 text-brand" aria-hidden /> {ts.title}
          </h2>
          <p className="text-sm text-neutral-600">{ts.intro}</p>
        </div>
        {!myId && <p className="text-xs text-amber-800">{t.onoffice.notLinked}</p>}
      </div>

      {/* pipeline */}
      <div className="card p-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <Filter className="h-4 w-4 text-neutral-500" aria-hidden /> {ts.pipeline}
        </h3>
        <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {pipeline.map(([st, v]) => (
            <li key={st}>
              <Link href={`/objekte?status=${encodeURIComponent(st)}`} className="block rounded-lg border border-neutral-200 p-3 transition-colors hover:border-brand">
                <p className="text-2xl font-bold tabular-nums">{v.all}</p>
                <p className="mt-0.5 truncate text-xs text-neutral-600">{st}</p>
                {myId && <p className={"mt-1 text-xs font-semibold " + (v.mine ? "text-brand" : "text-neutral-400")}>{ts.ofThemMine.replace("{n}", String(v.mine))}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {/* viewings & notary */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <CalendarDays className="h-4 w-4 text-neutral-500" aria-hidden /> {ts.nextTwoWeeks}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">{ts.apptCounts.replace("{v}", String(viewings)).replace("{n}", String(notaries))}</p>
          {keyAppts.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">{ts.noAppts}</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 text-sm">
              {keyAppts.map((a) => {
                const tone = toneOf(a);
                const mine = !!myId && a.user_ids.includes(myId);
                return (
                  <li key={a.id} className={"flex items-center gap-2 py-2 " + (mine ? "font-medium" : "")}>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden />
                    <span className="w-24 shrink-0 tabular-nums text-neutral-500">
                      {new Date(a.start_at).toLocaleDateString(dl, { weekday: "short", day: "numeric", month: "numeric", timeZone: "Europe/Berlin" })} {timeOf(a.start_at, locale)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {a.estate_id ? (
                        <Link href={`/objekte/${a.estate_id}`} className="hover:underline">
                          {a.subject || a.type_label}
                        </Link>
                      ) : (
                        a.subject || a.type_label
                      )}
                    </span>
                    {mine && <Mine />}
                    <Initials ids={a.user_ids} />
                  </li>
                );
              })}
            </ul>
          )}
          <Link href="/kalender?ansicht=team" className="mt-2 inline-block text-xs font-medium text-brand hover:underline">
            {t.onoffice.teamView} →
          </Link>
        </div>

        {/* activity, 7 days */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <ActivityIcon className="h-4 w-4 text-neutral-500" aria-hidden /> {ts.activity}
          </h3>
          {!act7 ? (
            <Unavailable />
          ) : act7.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">{ts.noActivity}</p>
          ) : (
            <>
              <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                {[...kinds]
                  .sort((a, b) => b[1].all - a[1].all)
                  .map(([k, v]) => (
                    <li key={k} className="rounded-md bg-neutral-100 px-2 py-1">
                      <b className="tabular-nums">{v.all}</b> {k}
                      {myId && v.mine > 0 && <span className="ml-1 text-brand">({ts.ofThemMine.replace("{n}", String(v.mine))})</span>}
                    </li>
                  ))}
              </ul>
              <ul className="mt-3 divide-y divide-neutral-100 text-sm">
                {latest.map((a: Activity) => {
                  const mine = isMe(a.user, me) || a.estateIds.some(mineEstate);
                  return (
                    <li key={a.id} className="flex items-center gap-2 py-1.5">
                      <span className="w-20 shrink-0 tabular-nums text-xs text-neutral-500">{a.date.slice(5, 16).replace("-", ".")}</span>
                      <span className="shrink-0 rounded bg-brand/10 px-1.5 py-0.5 text-[11px] font-medium text-brand">{a.kind || "–"}</span>
                      <Link href={`/objekte/${a.estateIds[0]}?tab=log`} className="min-w-0 flex-1 truncate hover:underline">
                        {label(a.estateIds[0])}
                      </Link>
                      {mine && <Mine />}
                      <ByText text={a.user} />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {/* quiet properties */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <BellRing className="h-4 w-4 text-amber-500" aria-hidden /> {ts.quiet}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">{ts.quietHint}</p>
          {!quiet ? (
            <Unavailable />
          ) : quiet.length === 0 ? (
            <p className="mt-2 text-sm text-green-700">{ts.noQuiet}</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 text-sm">
              {quiet.slice(0, 10).map((e) => (
                <li key={e.id} className="flex items-center gap-2 py-1.5">
                  <Link href={`/objekte/${e.id}?tab=log`} className="min-w-0 flex-1 truncate hover:underline">
                    {label(e.id)}
                  </Link>
                  {mineEstate(e.id) && <Mine />}
                  {e.user_id && <Initials ids={[e.user_id]} />}
                </li>
              ))}
              {quiet.length > 10 && <li className="pt-2 text-xs text-neutral-500">{ts.more.replace("{n}", String(quiet.length - 10))}</li>}
            </ul>
          )}
        </div>

        {/* open tasks */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <ClipboardList className="h-4 w-4 text-neutral-500" aria-hidden /> {ts.tasks}
          </h3>
          {!tasks ? (
            <Unavailable />
          ) : (
            <>
              <p className="mt-0.5 text-xs text-neutral-500">
                {ts.taskCounts.replace("{n}", String(tasks.length)).replace("{o}", String(overdue)).replace("{m}", String(myTasks))}
              </p>
              {taskList.length === 0 ? (
                <p className="mt-2 text-sm text-green-700">{ts.noTasks}</p>
              ) : (
                <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                  {taskList.map((k: OpenTask) => {
                    const late = k.deadline && k.deadline.slice(0, 10) < today;
                    return (
                      <li key={k.id} className="flex items-center gap-2 py-1.5">
                        <span className={"w-20 shrink-0 tabular-nums text-xs " + (late ? "font-semibold text-red-700" : "text-neutral-500")}>
                          {k.deadline ? k.deadline.slice(0, 10) : "–"}
                        </span>
                        {k.estateIds[0] ? (
                          <Link href={`/objekte/${k.estateIds[0]}?tab=tasks`} className="min-w-0 flex-1 truncate hover:underline">
                            {k.subject || "–"}
                          </Link>
                        ) : (
                          <span className="min-w-0 flex-1 truncate">{k.subject || "–"}</span>
                        )}
                        {isMe(k.responsible, me) && <Mine />}
                        <ByText text={k.responsible.split(" · ")[0]} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
