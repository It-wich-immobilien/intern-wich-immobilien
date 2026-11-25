// "Backoffice" section of the dashboard (WICH-3.5) – for the roles Organisation and Geschäftsführung.
// First version with what onOffice has (Caleb, 20.11.2026) – then refined with Sandra's answers.
//  • Fehlende Unterlagen: the Unterlagen-Checkliste across all properties (reserved/notary first, then active marketing)
//  • Notartermine der nächsten 30 Tage – with what is still missing for that property
//  • Ablaufende Fristen: Auftrag bis (mandate end) and Energieausweis gültig bis
//  • Offene Aufgaben in onOffice
import Link from "next/link";
import { CalendarClock, ClipboardCheck, ClipboardList, FileWarning, Scale } from "lucide-react";
import type { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { APPOINTMENT_FIELDS, ARCHIVED, type Appointment, type OnOfficeUser } from "@/lib/onoffice/data";
import { berlinDay, findPerson, personStyles, timeOf } from "@/lib/onoffice/style";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { officeEstates, type OfficeEstate } from "@/lib/onoffice/office";
import { openTasks } from "@/lib/onoffice/sales";

type M = Awaited<ReturnType<typeof getMessages>>["t"];
type EstateLite = { id: string; objektnr: string | null; title: string | null; status: string | null; user_id: string | null };

const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00`).getTime() + n * 86400000).toLocaleDateString("sv-SE");
// reserved / notary first, then active marketing, then the rest
const priority = (status: string | null) => (/reserviert|notar|abschluss|kaufvertrag/i.test(status ?? "") ? 0 : /aktive vermarktung/i.test(status ?? "") ? 1 : 2);

export async function BackofficeBoard({ users, t, locale }: { users: OnOfficeUser[]; t: M; locale: string }) {
  const tb = t.today.office;
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const persons = personStyles(users);
  const supabase = await createClient();
  const now = new Date();
  const today = berlinDay(now.toISOString());

  const [{ data: estateData }, { data: notaryData }, office, tasks] = await Promise.all([
    supabase.from("onoffice_estates").select("id, objektnr, title, status, user_id").limit(5000),
    supabase
      .from("onoffice_appointments")
      .select(APPOINTMENT_FIELDS)
      .neq("status", "canceled")
      .ilike("type_label", "%notar%")
      .gte("start_at", now.toISOString())
      .lt("start_at", new Date(now.getTime() + 30 * 86400000).toISOString())
      .order("start_at")
      .limit(50),
    onofficeConfigured()
      ? officeEstates().catch((err) => {
          console.warn("[onOffice] Backoffice:", err instanceof Error ? err.message : err);
          return null;
        })
      : Promise.resolve(null),
    onofficeConfigured() ? openTasks().catch(() => null) : Promise.resolve(null),
  ]);
  const estates = ((estateData ?? []) as EstateLite[]).filter((e) => e.status !== ARCHIVED);
  const byId = new Map(estates.map((e) => [e.id, e]));
  const label = (id: string) => {
    const e = byId.get(id);
    return e ? `${e.objektnr ?? `#${id}`}${e.title ? ` · ${e.title}` : ""}` : `#${id}`;
  };
  const missingOf = (o?: OfficeEstate) => (o ? o.checklist.filter((c) => !c.done).map((c) => c.label) : []);

  // missing documents
  const docs = office
    ? estates
        .map((e) => ({ e, o: office.get(e.id) }))
        .filter((x) => x.o && x.o.checklist.length && priority(x.e.status) <= 1 && missingOf(x.o).length)
        .sort((a, b) => priority(a.e.status) - priority(b.e.status) || missingOf(b.o).length - missingOf(a.o).length)
    : null;

  // notary appointments + what's missing
  const notary = ((notaryData ?? []) as Appointment[]).filter((a) => !a.private);

  // deadlines
  type Due = { id: string; kind: "auftrag" | "energy"; date: string };
  const due: Due[] = [];
  if (office)
    for (const e of estates) {
      const o = office.get(e.id);
      if (!o) continue;
      if (o.auftragBis && o.auftragBis >= addDays(today, -30) && o.auftragBis <= addDays(today, 60)) due.push({ id: e.id, kind: "auftrag", date: o.auftragBis });
      if (o.energyUntil && o.energyUntil <= addDays(today, 90) && priority(e.status) <= 1) due.push({ id: e.id, kind: "energy", date: o.energyUntil });
    }
  due.sort((a, b) => a.date.localeCompare(b.date));
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(dl, { day: "2-digit", month: "2-digit", year: "numeric" });

  const Unavailable = () => <p className="mt-2 text-sm text-amber-800">{t.today.sales.unavailable}</p>;
  const Badge = ({ userId }: { userId: string | null }) => {
    const p = userId ? persons.get(userId) : null;
    return p ? (
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${p.tone.dot}`} title={p.name}>
        {p.initials}
      </span>
    ) : null;
  };
  const Progress = ({ o }: { o: OfficeEstate }) => {
    const done = o.checklist.filter((c) => c.done).length;
    const pct = Math.round((done / Math.max(1, o.checklist.length)) * 100);
    return (
      <span className="flex w-28 shrink-0 items-center gap-1.5" title={`${done}/${o.checklist.length}`}>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
          <span className={`block h-full rounded-full ${pct === 100 ? "bg-green-500" : pct >= 50 ? "bg-brand" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
        </span>
        <span className="text-[11px] tabular-nums text-neutral-500">
          {done}/{o.checklist.length}
        </span>
      </span>
    );
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <ClipboardCheck className="h-5 w-5 text-brand" aria-hidden /> {tb.title}
        </h2>
        <p className="text-sm text-neutral-600">{tb.intro}</p>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {/* missing documents */}
        <div className="card p-5 xl:row-span-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <FileWarning className="h-4 w-4 text-amber-500" aria-hidden /> {tb.docs}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">{tb.docsHint}</p>
          {!docs ? (
            <Unavailable />
          ) : docs.length === 0 ? (
            <p className="mt-2 text-sm text-green-700">{tb.docsNone}</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 text-sm">
              {docs.slice(0, 14).map(({ e, o }) => {
                const missing = missingOf(o);
                return (
                  <li key={e.id} className="py-2">
                    <div className="flex items-center gap-2">
                      <Link href={`/objekte/${e.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                        {label(e.id)}
                      </Link>
                      <Badge userId={e.user_id} />
                      <Progress o={o!} />
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      <span className={priority(e.status) === 0 ? "font-semibold text-red-700" : ""}>{e.status}</span> · {tb.missing}:{" "}
                      {missing.slice(0, 4).join(", ")}
                      {missing.length > 4 && ` +${missing.length - 4}`}
                    </p>
                  </li>
                );
              })}
              {docs.length > 14 && <li className="pt-2 text-xs text-neutral-500">{t.today.sales.more.replace("{n}", String(docs.length - 14))}</li>}
            </ul>
          )}
        </div>

        {/* notary appointments */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <Scale className="h-4 w-4 text-brand" aria-hidden /> {tb.notary}
          </h3>
          {notary.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">{tb.notaryNone}</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 text-sm">
              {notary.map((a) => {
                const o = a.estate_id ? office?.get(a.estate_id) : undefined;
                const missing = missingOf(o);
                return (
                  <li key={a.id} className="py-2">
                    <div className="flex items-center gap-2">
                      <span className="w-28 shrink-0 tabular-nums text-neutral-500">
                        {new Date(a.start_at).toLocaleDateString(dl, { weekday: "short", day: "numeric", month: "numeric", timeZone: "Europe/Berlin" })} {timeOf(a.start_at, locale)}
                      </span>
                      {a.estate_id ? (
                        <Link href={`/objekte/${a.estate_id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                          {byId.has(a.estate_id) ? label(a.estate_id) : a.subject || a.type_label}
                        </Link>
                      ) : (
                        <span className="min-w-0 flex-1 truncate font-medium">{a.subject || a.type_label}</span>
                      )}
                      {a.user_ids.slice(0, 2).map((u) => (
                        <Badge key={u} userId={u} />
                      ))}
                    </div>
                    {o && o.checklist.length > 0 && (
                      <p className={"mt-0.5 text-xs " + (missing.length ? "text-red-700" : "text-green-700")}>
                        {missing.length ? `${tb.missing}: ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? ` +${missing.length - 4}` : ""}` : tb.allThere}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* deadlines */}
        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <CalendarClock className="h-4 w-4 text-neutral-500" aria-hidden /> {tb.deadlines}
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">{tb.deadlinesHint}</p>
          {!office ? (
            <Unavailable />
          ) : due.length === 0 ? (
            <p className="mt-2 text-sm text-green-700">{tb.deadlinesNone}</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 text-sm">
              {due.slice(0, 12).map((d) => {
                const past = d.date < today;
                return (
                  <li key={`${d.kind}${d.id}`} className="flex items-center gap-2 py-1.5">
                    <span className={"w-24 shrink-0 tabular-nums text-xs " + (past ? "font-semibold text-red-700" : "text-neutral-600")}>{fmt(d.date)}</span>
                    <span className={"shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium " + (d.kind === "auftrag" ? "bg-brand/10 text-brand" : "bg-amber-50 text-amber-800")}>
                      {d.kind === "auftrag" ? tb.auftragBis : tb.energy}
                    </span>
                    <Link href={`/objekte/${d.id}`} className="min-w-0 flex-1 truncate hover:underline">
                      {label(d.id)}
                    </Link>
                    <Badge userId={byId.get(d.id)?.user_id ?? null} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* tasks */}
        <div className="card p-5 xl:col-span-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <ClipboardList className="h-4 w-4 text-neutral-500" aria-hidden /> {t.today.sales.tasks}
          </h3>
          {!tasks ? (
            <Unavailable />
          ) : tasks.length === 0 ? (
            <p className="mt-2 text-sm text-green-700">{t.today.sales.noTasks}</p>
          ) : (
            <ul className="mt-2 grid gap-x-6 text-sm md:grid-cols-2">
              {tasks.slice(0, 10).map((k) => {
                const late = k.deadline && k.deadline.slice(0, 10) < today;
                const p = findPerson(persons, k.responsible.split(" · ")[0]);
                return (
                  <li key={k.id} className="flex items-center gap-2 border-b border-neutral-100 py-1.5">
                    <span className={"w-20 shrink-0 tabular-nums text-xs " + (late ? "font-semibold text-red-700" : "text-neutral-500")}>{k.deadline ? fmt(k.deadline.slice(0, 10)) : "–"}</span>
                    {k.estateIds[0] ? (
                      <Link href={`/objekte/${k.estateIds[0]}?tab=tasks`} className="min-w-0 flex-1 truncate hover:underline">
                        {k.subject || "–"}
                      </Link>
                    ) : (
                      <span className="min-w-0 flex-1 truncate">{k.subject || "–"}</span>
                    )}
                    {p && (
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${p.tone.dot}`} title={p.name}>
                        {p.initials}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
