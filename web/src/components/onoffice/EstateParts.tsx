// Building blocks of the property page (/objekte/<id>) – all server-rendered, read only.
// Customer data shown here comes live from onOffice and is never stored.
import type { ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronDown, ExternalLink, FileText, Globe, Lock, Mail, Minus, Paperclip, Phone, Smartphone, X } from "lucide-react";
import type { getMessages } from "@/i18n/server";
import { checklistDone, type EstateBox, type EstateField } from "@/lib/onoffice/estate";
import type { Interested, LogDetail, LogEntry, OFile, Person, StatWidget, Task } from "@/lib/onoffice/estateExtra";
import { findPerson, formatDuration, formatOnOfficeDate, type PersonStyle } from "@/lib/onoffice/style";

// Colleague as in onOffice: round badge with initials in their calendar colour + name
export function Who({ text, persons, small = false }: { text: string; persons: Map<string, PersonStyle>; small?: boolean }) {
  if (!text) return null;
  const p = findPerson(persons, text);
  return (
    <span className="inline-flex items-center gap-1.5" title={p?.name ?? text}>
      <span className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${small ? "h-5 w-5 text-[9px]" : "h-7 w-7 text-[11px]"} ${p?.tone.dot ?? "bg-neutral-400"}`}>
        {p?.initials ?? text.slice(0, 2).toUpperCase()}
      </span>
      {!small && <span className="text-sm text-neutral-700">{p?.name ?? text}</span>}
    </span>
  );
}

export type T = Awaited<ReturnType<typeof getMessages>>["t"]["onoffice"];

export const Empty = ({ children }: { children: ReactNode }) => <p className="card p-6 text-sm text-neutral-500">{children}</p>;

// ---------- fields (boxes like in onOffice) ----------
export function Box({ box, to }: { box: EstateBox; to: T }) {
  const longOnly = box.fields.every((f) => f.kind === "long");
  if (box.checklist) {
    const done = box.fields.filter(checklistDone).length;
    const pct = Math.round((done / box.fields.length) * 100);
    return (
      <section className="card mb-5 break-inside-avoid p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{box.title}</h2>
          <span className="text-sm text-neutral-500">{to.checklistDone.replace("{n}", String(done)).replace("{total}", String(box.fields.length))}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100">
          <div className={`h-full rounded-full ${pct === 100 ? "bg-green-500" : "bg-brand"}`} style={{ width: `${pct}%` }} />
        </div>
        <ul className="mt-3 divide-y divide-neutral-100 text-sm">
          {box.fields.map((f) => {
            const ok = checklistDone(f);
            return (
              <li key={f.name} className="flex items-center gap-2 py-1.5">
                {ok ? <Check className="h-4 w-4 shrink-0 text-green-600" aria-hidden /> : <X className="h-4 w-4 shrink-0 text-red-500" aria-hidden />}
                <span className={ok ? "" : "text-neutral-600"}>{f.label.replace(/^CL\s+/, "")}</span>
                {!f.empty && f.kind !== "bool" && !/^(nicht )?vorhanden$/i.test(f.value.replace(/[^\p{L}\s]/gu, "").trim()) && (
                  <span className="ml-auto text-xs text-neutral-500">{f.value}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
  return (
    <section className="card mb-5 break-inside-avoid p-5">
      <h2 className="font-semibold">{box.title}</h2>
      {longOnly ? (
        <div className="mt-3 space-y-4">
          {box.fields.map((f) => (
            <div key={f.name}>
              <h3 className="label-sm">{f.label}</h3>
              <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed">{f.empty ? "–" : f.value}</p>
            </div>
          ))}
        </div>
      ) : (
        <dl className="mt-2 text-sm">
          {box.fields.map((f) => (
            <Row key={f.name} f={f} to={to} />
          ))}
        </dl>
      )}
    </section>
  );
}

export function Row({ f, to }: { f: EstateField; to: T }) {
  if (f.kind === "long") {
    return (
      <div className="border-b border-neutral-100 py-2 last:border-0">
        <dt className="text-neutral-500">{f.label}</dt>
        <dd className="mt-1 whitespace-pre-wrap">{f.empty ? "–" : f.value}</dd>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 border-b border-neutral-100 py-2 last:border-0">
      <dt className="text-neutral-500">{f.label}</dt>
      <dd className="font-medium">
        {f.kind === "bool" ? (
          f.on ? (
            <span className="inline-flex items-center gap-1 text-green-700">
              <Check className="h-4 w-4" aria-hidden /> {to.yes}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-neutral-400">
              <Minus className="h-4 w-4" aria-hidden /> {to.no}
            </span>
          )
        ) : f.empty ? (
          <span className="text-neutral-300">–</span>
        ) : (
          f.value
        )}
      </dd>
    </div>
  );
}


// ---------- people ----------
const firstOf = (v: string) => v.split(",")[0].trim();
const tel = (v: string) => `tel:${firstOf(v).replace(/[^\d+]/g, "")}`;

export function PersonLine({ p, full = false }: { p: Person; full?: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      <b className="font-semibold text-neutral-800">{p.name}</b>
      {p.company && <span className="text-neutral-500">{p.company}</span>}
      {full && p.place && <span className="text-neutral-500">{p.place}</span>}
      {p.phone && (
        <a href={tel(p.phone)} className="inline-flex items-center gap-1 text-brand hover:underline">
          <Phone className="h-3.5 w-3.5" aria-hidden /> {firstOf(p.phone)}
        </a>
      )}
      {p.mobile && (
        <a href={tel(p.mobile)} className="inline-flex items-center gap-1 text-brand hover:underline">
          <Smartphone className="h-3.5 w-3.5" aria-hidden /> {firstOf(p.mobile)}
        </a>
      )}
      {p.email && (
        <a href={`mailto:${firstOf(p.email)}`} className="inline-flex items-center gap-1 text-brand hover:underline">
          <Mail className="h-3.5 w-3.5" aria-hidden /> {firstOf(p.email)}
        </a>
      )}
    </span>
  );
}

const Count = ({ n }: { n: number }) => <span className="text-sm font-normal text-neutral-400">{n}</span>;

export function InterestedTab({ people, suitors, suitorsError, to }: { people: Interested[]; suitors: Person[]; suitorsError: boolean; to: T }) {
  const already = new Set(people.map((p) => p.id));
  const more = suitors.filter((s) => !already.has(s.id));
  return (
    <div className="space-y-5">
      {people.length === 0 ? (
        <Empty>{to.noInterested}</Empty>
      ) : (
        <section className="card p-5">
          <h2 className="font-semibold">
            {to.tabs.interested} <Count n={people.length} />
          </h2>
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {people.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 py-2.5 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
                <PersonLine p={p} full />
                <div className="shrink-0 text-xs text-neutral-500 lg:text-right">
                  {p.last ? (
                    <p>
                      {to.lastActivity}: <b className="text-neutral-700">{p.last.date.slice(8, 10)}.{p.last.date.slice(5, 7)}.{p.last.date.slice(0, 4)}</b> · {[p.last.kind, p.last.type].filter(Boolean).join(" / ")}
                      {p.last.user && <> · {p.last.user}</>}
                    </p>
                  ) : (
                    <p>{to.noActivity}</p>
                  )}
                  <p>
                    {to.contactsCount.replace("{n}", String(p.contacts))}
                    {p.offer && (
                      <>
                        {" · "}
                        {to.offer}: <b className="text-neutral-700">{p.offer}</b>
                      </>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card p-5">
        <h2 className="font-semibold">
          {to.suitors} <Count n={more.length} />
        </h2>
        <p className="mt-0.5 text-xs text-neutral-500">{to.suitorsNote}</p>
        {suitorsError ? (
          <p className="mt-2 text-sm text-amber-800">{to.tabError}</p>
        ) : more.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">{to.noSuitors}</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {more.map((p) => (
              <li key={p.id} className="py-2">
                <PersonLine p={p} full />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// ---------- Maklerbuch ----------
export function LogTab({
  log,
  to,
  estateId,
  openId,
  entry,
  persons,
  locale,
}: {
  log: { entries: LogEntry[]; total: number };
  to: T;
  estateId: string;
  openId: string | null;
  entry: LogDetail | null;
  persons: Map<string, PersonStyle>;
  locale: string;
}) {
  if (!log.entries.length) return <Empty>{to.noLog}</Empty>;
  return (
    <section className="card p-5">
      <h2 className="font-semibold">
        {to.tabs.log} <Count n={log.total} />
      </h2>
      {log.total > log.entries.length && <p className="mt-1 text-xs text-neutral-500">{to.logLimited.replace("{n}", String(log.entries.length))}</p>}
      <ol className="mt-3 border-l-2 border-neutral-100">
        {log.entries.map((e) => {
          const open = openId === e.id;
          return (
            <li key={e.id} id={`e-${e.id}`} className={`relative scroll-mt-4 py-3 pl-5 ${open ? "rounded-r-lg bg-brand/5" : ""}`}>
              <span className="absolute -left-[5px] top-4 h-2 w-2 rounded-full bg-brand" aria-hidden />
              <Link
                href={open ? `/objekte/${estateId}?tab=log#e-${e.id}` : `/objekte/${estateId}?tab=log&eintrag=${e.id}#e-${e.id}`}
                scroll={false}
                className="float-right ml-3 inline-flex items-center gap-0.5 text-xs font-medium text-brand hover:underline"
              >
                {open ? to.logClose : to.logOpen}
                <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} aria-hidden />
              </Link>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <Who text={e.user} persons={persons} />
                <span className="font-semibold tabular-nums">{formatOnOfficeDate(e.date, locale)}</span>
                {e.kind && <span className="rounded bg-brand/10 px-1.5 py-0.5 text-xs font-medium text-brand">{e.kind}</span>}
                {e.type && <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600">{e.type}</span>}
                {formatDuration(e.duration) && <span className="text-neutral-400">· {formatDuration(e.duration)}</span>}
              </div>
              {e.people.length > 0 && (
                <div className="mt-1 space-y-0.5 text-sm">
                  {e.people.map((p) => (
                    <PersonLine key={p.id} p={p} />
                  ))}
                </div>
              )}
              {e.note && <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-700">{e.note}</p>}
              {(e.features || e.reason) && (
                <p className="mt-1 text-xs text-neutral-500">{[e.features, e.reason && `${to.cancelReason}: ${e.reason}`].filter(Boolean).join(" · ")}</p>
              )}
              {open && <LogDetailBox d={entry} to={to} estateId={estateId} persons={persons} locale={locale} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LogDetailBox({ d, to, estateId, persons, locale }: { d: LogDetail | null; to: T; estateId: string; persons: Map<string, PersonStyle>; locale: string }) {
  if (!d) return <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{to.logDetailError}</p>;
  const editor = d.editor ? findPerson(persons, d.editor)?.name ?? d.editor : "";
  const rows = [
    [to.logFields.created, formatOnOfficeDate(d.created, locale)],
    [to.logFields.edited, [formatOnOfficeDate(d.edited, locale), editor].filter(Boolean).join(" · ")],
    [to.logFields.mailDate, formatOnOfficeDate(d.mailDate, locale)],
    [to.logFields.level, d.level],
    [to.logFields.cost, d.cost && !/^0([.,]0+)?(\s*€)?$/.test(d.cost) ? d.cost : ""],
    [to.logFields.duration, formatDuration(d.duration)],
    [to.logFields.offeredFor, d.offeredFor],
    [to.logFields.features, d.features],
    [to.cancelReason, d.reason],
  ].filter(([, v]) => v);
  return (
    <div className="mt-3 space-y-3 rounded-lg border border-neutral-200 bg-white p-4 text-sm">
      {rows.length > 0 && (
        <dl className="grid gap-x-6 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 border-b border-neutral-100 py-1.5">
              <dt className="text-neutral-500">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {d.people.length > 0 && (
        <div>
          <h3 className="label-sm">{to.logFields.people}</h3>
          <ul className="mt-1 space-y-1">
            {d.people.map((p) => (
              <li key={p.id}>
                <PersonLine p={p} full />
              </li>
            ))}
          </ul>
        </div>
      )}
      {d.mail ? (
        <div>
          <h3 className="label-sm">{to.logFields.mail}</h3>
          <pre className="mt-1 max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-md bg-neutral-50 p-3 font-sans text-[13px] leading-relaxed">{d.mail}</pre>
        </div>
      ) : (
        /mail/i.test(d.kind) && <p className="text-xs text-neutral-500">{to.logNoMail}</p>
      )}
      {d.attachments.length > 0 && (
        <div>
          <h3 className="label-sm">{to.logFields.attachments}</h3>
          <ul className="mt-1 flex flex-wrap gap-2">
            {d.attachments.map((f, i) => (
              <li key={f}>
                <a
                  href={`/objekte/${estateId}/datei/${f}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden /> {to.attachment} {i + 1}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-neutral-400">{to.attachmentNote}</p>
        </div>
      )}
    </div>
  );
}

// ---------- Aufgaben ----------
export function TasksTab({ tasks, to, persons }: { tasks: Task[]; to: T; persons: Map<string, PersonStyle> }) {
  if (!tasks.length) return <Empty>{to.noTasks}</Empty>;
  return (
    <section className="card p-5">
      <h2 className="font-semibold">
        {to.tabs.tasks} <Count n={tasks.length} />
      </h2>
      <ul className="mt-2 divide-y divide-neutral-100">
        {tasks.map((k) => (
          <li key={k.id} className={`py-3 text-sm ${k.done ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              {k.responsible && <Who text={k.responsible.split(" · ")[0]} persons={persons} small />}
              {k.done ? <Check className="h-4 w-4 shrink-0 text-green-600" aria-hidden /> : null}
              <b className={k.done ? "line-through" : ""}>{k.subject || to.taskNoSubject}</b>
              {k.status && <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-700">{k.status}</span>}
              {k.prio && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-800">{to.prio}: {k.prio}</span>}
              {k.type && <span className="text-xs text-neutral-500">{k.type}</span>}
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              {[
                k.responsible && `${to.responsible}: ${k.responsible}`,
                k.editor && `${to.taskEditor}: ${k.editor}`,
                k.deadline && `${to.deadline}: ${k.deadline}`,
                k.created && `${to.created}: ${k.created.slice(0, 10)}${k.createdBy ? ` (${k.createdBy})` : ""}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {k.text && <p className="mt-1 whitespace-pre-wrap text-neutral-700">{k.text}</p>}
            {k.comments && (
              <details className="mt-1">
                <summary className="cursor-pointer text-xs font-medium text-brand">{to.taskComments}</summary>
                <pre className="mt-1 whitespace-pre-wrap rounded-md bg-neutral-50 p-2 font-sans text-xs leading-relaxed">{k.comments}</pre>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- Dateien ----------
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 0 ? `${Math.max(1, Math.round(n / 1024))} KB` : "");

export function FilesTab({ files, estateId, to }: { files: OFile[]; estateId: string; to: T }) {
  if (!files.length) return <Empty>{to.noFiles}</Empty>;
  const href = (f: OFile) => f.link || `/objekte/${estateId}/datei/${f.id}`;
  const photos = files.filter((f) => !f.internal && f.image);
  const docs = files.filter((f) => !f.internal && !f.image);
  const internal = files.filter((f) => f.internal);
  // publication: per portal, how many files are published there
  const portals = new Map<string, number>();
  for (const f of files) for (const p of f.portals) portals.set(p.name, (portals.get(p.name) ?? 0) + (p.on ? 1 : 0));
  const DocList = ({ list, icon }: { list: OFile[]; icon: "doc" | "lock" }) => (
    <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((d) => (
        <li key={d.id}>
          <a href={href(d)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50">
            {d.link ? (
              <ExternalLink className="h-4 w-4 shrink-0 text-brand" aria-hidden />
            ) : icon === "lock" ? (
              <Lock className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
            ) : (
              <FileText className="h-4 w-4 shrink-0 text-red-500" aria-hidden />
            )}
            <span className="min-w-0 flex-1 truncate" title={d.name}>
              {d.title}
            </span>
            <span className="shrink-0 text-xs text-neutral-400">{[d.type, kb(d.size)].filter(Boolean).join(" · ")}</span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-5">
      {portals.size > 0 && (
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Globe className="h-4 w-4 text-neutral-500" aria-hidden /> {to.publication}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {[...portals].map(([name, n]) => (
              <li key={name} className={`rounded-md px-2 py-1 ${n ? "bg-green-50 text-green-800" : "bg-neutral-100 text-neutral-500"}`}>
                {n ? <Check className="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : "–"} {name} {n > 0 && <span className="text-xs">({to.filesPublished.replace("{n}", String(n))})</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-neutral-400">{to.publicationNote}</p>
        </section>
      )}
      {photos.length > 0 && (
        <section className="card p-5">
          <h2 className="font-semibold">
            {to.photos} <Count n={photos.length} />
          </h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((p) => (
              <li key={p.id}>
                <a href={href(p)} target="_blank" rel="noopener noreferrer" className="group block">
                  {p.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.thumb} alt={p.title} loading="lazy" className="aspect-4/3 w-full rounded-lg object-cover transition group-hover:opacity-90" />
                  ) : (
                    <span className="flex aspect-4/3 w-full items-center justify-center rounded-lg bg-neutral-100 text-xs text-neutral-400">{p.type}</span>
                  )}
                  <p className="mt-1 truncate text-xs text-neutral-600">
                    <span className="text-neutral-400">{p.type}</span> {p.title}
                  </p>
                  {p.portals.some((x) => x.on) && <p className="truncate text-[11px] text-green-700"><Check className="mr-0.5 inline h-3 w-3 align-[-1px]" aria-hidden />{p.portals.filter((x) => x.on).map((x) => x.name).join(", ")}</p>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {docs.length > 0 && (
        <section className="card p-5">
          <h2 className="font-semibold">
            {to.documents} <Count n={docs.length} />
          </h2>
          <DocList list={docs} icon="doc" />
        </section>
      )}
      {internal.length > 0 && (
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Lock className="h-4 w-4 text-neutral-500" aria-hidden /> {to.internalFiles} <Count n={internal.length} />
          </h2>
          <DocList list={internal} icon="lock" />
        </section>
      )}
      <p className="text-xs text-neutral-400">{to.filesNote}</p>
    </div>
  );
}

// ---------- Statistik ----------
export function StatsTab({ widgets, to }: { widgets: StatWidget[]; to: T }) {
  if (!widgets.length) return <p className="card p-6 text-sm text-neutral-500">{to.noStats}</p>;
  return (
    <div className="gap-5 lg:columns-2">
      {widgets.map((w) => {
        const max = Math.max(1, ...w.rows.map((r) => Number(r.value.replace(/[^\d.-]/g, "")) || 0));
        return (
          <section key={w.id} className="card mb-5 break-inside-avoid p-5">
            <h2 className="font-semibold">{w.title}</h2>
            {(w.groupBy || w.target) && (
              <p className="mt-0.5 flex justify-between text-xs text-neutral-400">
                <span>{w.groupBy}</span>
                <span>{w.target}</span>
              </p>
            )}
            <ul className="mt-2 text-sm">
              {w.rows.map((r, i) => {
                const n = Number(r.value.replace(/[^\d.-]/g, "")) || 0;
                return (
                  <li key={i} className="border-b border-neutral-100 py-1.5 last:border-0">
                    <div className="flex justify-between gap-3">
                      <span className="text-neutral-600">{r.label}</span>
                      <b>{r.value}</b>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-neutral-100">
                      <div className="h-full rounded-full bg-brand/60" style={{ width: `${(n / max) * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            {w.sum && (
              <p className="mt-2 flex justify-between border-t border-neutral-200 pt-2 text-sm font-semibold">
                <span>{w.sum.label}</span>
                <span>{w.sum.value}</span>
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

