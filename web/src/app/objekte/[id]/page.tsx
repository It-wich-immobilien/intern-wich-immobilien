// /objekte/<id> – one property with ALL its information, read live from onOffice (read only, nothing stored).
// Built like the property in onOffice: tabs Grunddaten · Preise/Flächen · Details · Freitexte · Dateien ·
// Interessenten · Maklerbuch · Aufgaben · Statistik · Termine. Header: Titelbild, key facts, Beteiligte
// (Eigentümer, Käufer, Mieter, Ansprechpartner) and linked properties (Einheiten / Hauptobjekt).
// The field tabs come from onOffice's own boxes (incl. Wich's boxes like "Unterlagen Checkliste").
// Tab-specific data (Interessenten, Maklerbuch, Aufgaben, Statistik, Termine, Dateien) is only read when the tab is open.
// Every look at customer data is logged (log_onoffice_view, migration 0028).
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Building2, CalendarDays, Layers, MapPin, TriangleAlert } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { APPOINTMENT_FIELDS, ESTATE_FIELDS, address, onofficeUsers, type Appointment, type Estate } from "@/lib/onoffice/data";
import { estateDetails, estateFiles, type EstateFile, type TabKey } from "@/lib/onoffice/estate";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { personStyles } from "@/lib/onoffice/style";
import {
  estateAllFiles,
  estateAppointments,
  estateInterested,
  estateLinked,
  estateLog,
  estateLogEntry,
  estateParties,
  estateStats,
  estateSuitors,
  estateTasks,
  type Interested,
  type LogDetail,
  type LogEntry,
  type OFile,
  type Person,
  type StatWidget,
  type Task,
} from "@/lib/onoffice/estateExtra";
import { AppointmentRow } from "@/components/onoffice/AppointmentRow";
import { Box, Empty, FilesTab, InterestedTab, LogTab, PersonLine, StatsTab, TasksTab } from "@/components/onoffice/EstateParts";
import { Alert } from "@/components/ui/Alert";

type Tab = TabKey | "files" | "interested" | "log" | "tasks" | "stats" | "appointments";
const TABS: Tab[] = ["base", "prices", "details", "texts", "files", "interested", "log", "tasks", "stats", "appointments"];
const FIELD_TABS: Tab[] = ["base", "prices", "details", "texts"];
// which area goes into the access log
const LOG_AREA: Record<Tab, string> = {
  base: "objekt",
  prices: "objekt",
  details: "objekt",
  texts: "objekt",
  files: "objekt",
  interested: "interessenten",
  log: "maklerbuch",
  tasks: "aufgaben",
  stats: "statistik",
  appointments: "termine",
};

export default async function EstatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; leer?: string; eintrag?: string }>;
}) {
  const { t, locale } = await getMessages();
  const to = t.onoffice;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d{1,10}$/.test(id)) redirect("/objekte");
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "base";
  const showEmpty = sp.leer === "1";
  const entryId = tab === "log" && /^\d{1,12}$/.test(sp.eintrag ?? "") ? sp.eintrag! : null;

  const supabase = await createClient();
  const [{ data: row }, users, { data: apptCopy }] = await Promise.all([
    supabase.from("onoffice_estates").select(ESTATE_FIELDS).eq("id", id).maybeSingle(),
    onofficeUsers(),
    supabase.from("onoffice_appointments").select(APPOINTMENT_FIELDS).eq("estate_id", id).order("start_at").limit(50),
  ]);
  const e = row as Estate | null;
  if (!e) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert kind="error">{to.estateNotFound}</Alert>
        <Link href="/objekte" className="text-sm underline">
          ← {to.estatesTitle}
        </Link>
      </div>
    );
  }
  const people = new Map(users.map((u) => [u.id, u.name ?? u.username ?? u.id]));
  const persons = personStyles(users);

  // access log (who looked at which customer data) – the page still works if it fails, the error is in the terminal
  const logView = (what: string, detail?: string) =>
    supabase.rpc("log_onoffice_view", { p_what: what, p_estate: id, p_detail: detail ?? null }).then(({ error }: { error: { message: string } | null }) => {
      if (error) console.error(`[objekt ${id}] Protokoll:`, error.message);
    });

  // ---- live from onOffice (in parallel) ----
  let details: Awaited<ReturnType<typeof estateDetails>> = null;
  let pictures: EstateFile[] = [];
  let parties: Awaited<ReturnType<typeof estateParties>> = [];
  let linked = { units: [] as number[], parents: [] as number[] };
  let interested: Interested[] = [];
  let suitors: Person[] = [];
  let suitorsError = false;
  let log = { entries: [] as LogEntry[], total: 0 };
  let entry: LogDetail | null = null;
  let tasks: Task[] = [];
  let stats: StatWidget[] = [];
  let files: OFile[] = [];
  let appts: Appointment[] = (apptCopy ?? []) as Appointment[];
  let apptsLive = false;
  let liveError = false;
  let tabError = false;

  if (onofficeConfigured()) {
    const fail = (what: string, err: unknown) => console.error(`[objekt ${id}${what ? ` ${what}` : ""}]`, err instanceof Error ? err.message : err);
    const tabLoad: Promise<unknown> =
      tab === "interested"
        ? estateInterested(id)
        : tab === "log"
          ? estateLog(id)
          : tab === "tasks"
            ? estateTasks(id)
            : tab === "stats"
              ? estateStats(id)
              : tab === "files"
                ? estateAllFiles(id)
                : tab === "appointments"
                  ? estateAppointments(id)
                  : Promise.resolve(null);
    const [d, pic, par, lin, x, y, z] = await Promise.allSettled([
      estateDetails(id),
      estateFiles(id),
      estateParties(id),
      estateLinked(id),
      tabLoad,
      entryId ? estateLogEntry(id, entryId) : Promise.resolve(null),
      tab === "interested" ? estateSuitors(id, e) : Promise.resolve([] as Person[]),
      logView(LOG_AREA[tab]),
      entryId ? logView("maklerbuch_eintrag", entryId) : Promise.resolve(),
    ]);
    if (d.status === "fulfilled") details = d.value;
    else {
      fail("", d.reason);
      liveError = true;
    }
    if (pic.status === "fulfilled") pictures = pic.value;
    else fail("bilder", pic.reason);
    if (par.status === "fulfilled") parties = par.value;
    else fail("beteiligte", par.reason);
    if (lin.status === "fulfilled") linked = lin.value;
    else fail("verknüpfungen", lin.reason);
    if (x.status === "fulfilled") {
      if (tab === "interested") interested = x.value as Interested[];
      if (tab === "log") log = x.value as typeof log;
      if (tab === "tasks") tasks = x.value as Task[];
      if (tab === "stats") stats = x.value as StatWidget[];
      if (tab === "files") files = x.value as OFile[];
      if (tab === "appointments") {
        appts = x.value as Appointment[];
        apptsLive = true;
      }
    } else {
      fail(tab, x.reason);
      // Termine: if the live read fails, our copy (last 7 / next 30 days) is shown instead
      if (tab !== "appointments") tabError = true;
    }
    if (y.status === "fulfilled") entry = y.value;
    else fail(`maklerbuch ${entryId}`, y.reason);
    if (z.status === "fulfilled") suitors = z.value;
    else {
      fail("suchkunden", z.reason);
      suitorsError = true;
    }
  }

  // linked properties: names from our copy
  const linkedIds = [...linked.parents, ...linked.units].map(String);
  const { data: linkedRows } = linkedIds.length
    ? await supabase.from("onoffice_estates").select(ESTATE_FIELDS).in("id", linkedIds)
    : { data: [] as Estate[] };
  const linkedMap = new Map(((linkedRows ?? []) as Estate[]).map((x) => [x.id, x]));

  const cover = pictures.find((p) => p.type === "Titelbild") ?? pictures.find((p) => p.image);
  const money = (n: number | null, rent = false) =>
    n == null ? null : `${n.toLocaleString(locale === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 0 })} €${rent ? ` ${to.perMonth}` : ""}`;
  const pick = (...names: string[]) => names.map((n) => details?.raw[n]).find((v) => v && !/^(0|0[.,]0+)(\s|$)/.test(v));
  const facts = [
    { label: to.facts.price, value: e.vermarktungsart === "Miete" ? money(e.rent, true) : money(e.price) },
    { label: to.facts.living, value: pick("wohnflaeche") },
    { label: to.facts.rooms, value: pick("anzahl_zimmer") },
    { label: to.facts.plot, value: pick("grundstuecksflaeche") },
    { label: to.facts.built, value: pick("baujahr") },
  ].filter((f) => f.value);

  // hidden by default: empty fields and "Nein" (not in a checklist – there "missing" is the point)
  const boxesOf = (k: TabKey) =>
    (details?.boxes ?? [])
      .filter((b) => b.tab === k)
      .map((b) => ({ ...b, fields: showEmpty || b.checklist ? b.fields : b.fields.filter((f) => !f.empty && !(f.kind === "bool" && !f.on)) }))
      .filter((b) => b.fields.length);
  const counts: Partial<Record<Tab, number>> = {
    base: boxesOf("base").reduce((n, b) => n + b.fields.length, 0),
    prices: boxesOf("prices").reduce((n, b) => n + b.fields.length, 0),
    details: boxesOf("details").reduce((n, b) => n + b.fields.length, 0),
    texts: boxesOf("texts").reduce((n, b) => n + b.fields.length, 0),
    ...(tab === "files" ? { files: files.length } : {}),
    ...(tab === "interested" ? { interested: interested.length } : {}),
    ...(tab === "log" ? { log: log.total } : {}),
    ...(tab === "tasks" ? { tasks: tasks.filter((k) => !k.done).length } : {}),
    ...(tab === "appointments" ? { appointments: appts.length } : {}),
  };
  const href = (k: Tab, empty = showEmpty) => `/objekte/${id}?${new URLSearchParams({ ...(k !== "base" ? { tab: k } : {}), ...(empty ? { leer: "1" } : {}) })}`;
  const now = new Date().toISOString();
  const upcoming = appts.filter((a) => (a.end_at ?? a.start_at) >= now).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const past = appts.filter((a) => (a.end_at ?? a.start_at) < now).sort((a, b) => b.start_at.localeCompare(a.start_at));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/objekte" className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {to.estatesTitle}
      </Link>

      {/* header */}
      <header className="card flex flex-col gap-5 p-5 md:flex-row md:p-6">
        {cover && (
          <Link href={href("files")} className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover.url} alt={cover.title} className="h-44 w-full rounded-lg object-cover md:h-40 md:w-60" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-neutral-500">
            <Building2 className="h-4 w-4" aria-hidden />
            {e.objektnr ?? `#${e.id}`}
            {e.status && <span className="rounded bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">{e.status}</span>}
            {[e.objektart, e.vermarktungsart].filter(Boolean).length > 0 && (
              <span className="font-normal">· {[e.objektart, e.vermarktungsart].filter(Boolean).join(" · ")}</span>
            )}
          </p>
          <h1 className="mt-2 text-2xl font-bold md:text-3xl">{e.title || address(e) || "–"}</h1>
          {address(e) && (
            <p className="mt-1 flex items-center gap-1 text-neutral-600">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden /> {address(e)}
            </p>
          )}
          <p className="mt-1 text-sm text-neutral-500">
            {to.responsible}:{" "}
            {e.user_id && persons.get(e.user_id) ? (
              <span className={`mx-1 inline-grid h-5 w-5 place-items-center rounded-full align-middle text-[9px] font-bold text-white ${persons.get(e.user_id)!.tone.dot}`}>
                {persons.get(e.user_id)!.initials}
              </span>
            ) : null}
            <b className="text-neutral-700">{e.user_id ? people.get(e.user_id) ?? e.user_id : "–"}</b>
          </p>
          {parties.length > 0 && (
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              {parties.map((g) => (
                <div key={g.role}>
                  <dt className="label-sm">{to.roles[g.role]}</dt>
                  {g.people.map((p) => (
                    <dd key={p.id} className="mt-0.5">
                      <PersonLine p={p} />
                    </dd>
                  ))}
                </div>
              ))}
            </dl>
          )}
          {linkedIds.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <Layers className="h-4 w-4 text-neutral-500" aria-hidden />
              {linked.parents.length > 0 && <span className="label-sm">{to.mainEstate}</span>}
              {linked.parents.map((x) => (
                <LinkedChip key={`p${x}`} id={String(x)} e={linkedMap.get(String(x))} />
              ))}
              {linked.units.length > 0 && <span className="label-sm">{to.units}</span>}
              {linked.units.map((x) => (
                <LinkedChip key={`u${x}`} id={String(x)} e={linkedMap.get(String(x))} />
              ))}
            </div>
          )}
          {facts.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {facts.map((f) => (
                <div key={f.label} className="rounded-lg bg-neutral-50 p-3">
                  <dt className="label-sm">{f.label}</dt>
                  <dd className="mt-1 text-lg font-semibold">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </header>

      {liveError && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> {to.liveError}
        </p>
      )}

      {/* tabs like in onOffice – scrolls sideways on small screens */}
      <nav className="-mx-1 flex items-center gap-x-1 overflow-x-auto border-b border-neutral-200 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((k) => (
          <Link
            key={k}
            href={href(k)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${
              tab === k ? "border-brand text-brand" : "border-transparent text-neutral-500 hover:text-neutral-900"
            }`}
          >
            {to.tabs[k]}
            {counts[k] != null && <span className="ml-1.5 text-xs text-neutral-400">{counts[k]}</span>}
          </Link>
        ))}
        {FIELD_TABS.includes(tab) && (
          <Link href={href(tab, !showEmpty)} className="ml-auto shrink-0 pb-1 pl-3 text-xs whitespace-nowrap text-neutral-500 underline-offset-2 hover:underline">
            {showEmpty ? to.hideEmpty : to.showEmpty}
          </Link>
        )}
      </nav>

      {/* content */}
      {tabError ? (
        <p className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> {to.tabError}
        </p>
      ) : tab === "files" ? (
        <FilesTab files={files} estateId={id} to={to} />
      ) : tab === "interested" ? (
        <InterestedTab people={interested} suitors={suitors} suitorsError={suitorsError} to={to} />
      ) : tab === "log" ? (
        <LogTab log={log} to={to} estateId={id} openId={entryId} entry={entry} persons={persons} locale={locale} />
      ) : tab === "tasks" ? (
        <TasksTab tasks={tasks} to={to} persons={persons} />
      ) : tab === "stats" ? (
        <StatsTab widgets={stats} to={to} />
      ) : tab === "appointments" ? (
        <div className="space-y-5">
          {!apptsLive && <p className="text-sm text-amber-800">{to.apptsCopyOnly}</p>}
          {appts.length === 0 ? (
            <Empty>{to.noEstateAppointments}</Empty>
          ) : (
            [
              { title: to.apptsUpcoming, list: upcoming },
              { title: to.apptsPast, list: past },
            ]
              .filter((g) => g.list.length)
              .map((g) => (
                <section key={g.title} className="card p-4">
                  <h2 className="flex items-center gap-2 font-semibold">
                    <CalendarDays className="h-4 w-4 text-neutral-500" aria-hidden /> {g.title}
                    <span className="text-sm font-normal text-neutral-400">{g.list.length}</span>
                  </h2>
                  <ul className="mt-1 divide-y divide-neutral-100">
                    {g.list.map((a) => (
                      <AppointmentRow
                        key={a.id}
                        a={a}
                        people={people}
                        locale={locale}
                        t={to}
                        compact
                        right={
                          <span className="text-neutral-500">
                            {new Date(a.start_at).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              timeZone: "Europe/Berlin",
                            })}
                          </span>
                        }
                      />
                    ))}
                  </ul>
                </section>
              ))
          )}
        </div>
      ) : details && boxesOf(tab).length === 0 ? (
        <Empty>{to.noDetails}</Empty>
      ) : (
        <div className="gap-5 lg:columns-2">
          {boxesOf(tab).map((b) => (
            <Box key={b.title} box={b} to={to} />
          ))}
        </div>
      )}

      <p className="text-xs text-neutral-400">{to.liveNote}</p>
    </div>
  );
}

function LinkedChip({ id, e }: { id: string; e?: Estate }) {
  return (
    <Link href={`/objekte/${id}`} className="rounded-md border border-neutral-200 px-2 py-0.5 text-xs hover:bg-neutral-50">
      <b>{e?.objektnr ?? `#${id}`}</b> {e?.title ? `· ${e.title.slice(0, 50)}` : ""}
    </Link>
  );
}
