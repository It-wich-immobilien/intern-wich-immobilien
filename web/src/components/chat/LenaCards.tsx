"use client";
// Karten von Lena im KI-Chat (WICH-8): Vorschau für eine Aufgabe (AUF), ein WICH-Ticket oder eine Änderung an einem
// vorhandenen Ticket. Alles änderbar; erst mit „Anlegen“/„Übernehmen“ passiert etwas. Nur die neueste Karte ist aktiv.
// Personen (für wen, Prüfer:in, Beteiligte): Auswahl aus den aktiven Kolleg:innen; Lenas Vorschlag ist vorausgewählt.
// WICH: Beteiligte gelten auch für alle Unteraufgaben; Prüfer:in und Fälligkeit nur für das Haupt-Ticket.
import { useEffect, useState, type ReactNode } from "react";
import { ListChecks, ListTodo, Paperclip, PencilLine, Plus, X } from "lucide-react";
import { PRIORITIES, STATUSES } from "@/lib/tickets/types";
import { ticketForEdit, type EditableTicket } from "@/lib/ai/lenaActions";
import { isNoneName, type EditDraft, type TaskDraft, type WichDraft } from "@/lib/ai/ticketDraft";

// a sub-task in the card: reviewer and people already as ids
type SubForm = { title: string; description: string; priority: Prio; due: string; reviewer: string; people: string[] };
import type { PersonOption } from "@/lib/tickets/people";
import type { Messages } from "@/i18n/config";

import { GermanHint } from "@/components/ui/GermanHint";
type T = Messages["chat"]["lena"];
type Prio = (typeof PRIORITIES)[number];
const field = "field mt-1 block w-full py-1.5 text-sm";

// Lenas „fuer“ (Name oder „ich“) → Profil; „“ = ich
function match(people: PersonOption[], me: string, name: string): string {
  const n = name.trim().toLowerCase();
  if (!n || ["ich", "mir", "mich", "me", "myself"].includes(n)) return "";
  const hit =
    people.find((p) => p.name.toLowerCase() === n) ??
    people.find((p) => p.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]) ??
    people.find((p) => p.name.toLowerCase().includes(n));
  return hit && hit.id !== me ? hit.id : "";
}

// Kolleg:innen laden (nur für die aktive Karte)
// Kolleg:innen laden – über /api/people statt Server-Aktion (Bug 30.11.2026: hing das Laden, wartete auch „Anlegen“).
// Höchstens 15 Sekunden; danach „Erneut laden“ statt einer stillen, leeren Auswahl.
type PeopleState = { me: string; people: PersonOption[]; ready: boolean; failed: boolean };
function usePeople(active: boolean) {
  const [state, setState] = useState<PeopleState>({ me: "", people: [], ready: false, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    fetch("/api/people", { cache: "no-store", signal: AbortSignal.timeout(15000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((r: { me: string; people: PersonOption[] }) => alive && setState({ ...r, ready: true, failed: false }))
      .catch(() => alive && setState((s) => ({ ...s, ready: true, failed: true })));
    return () => {
      alive = false;
    };
  }, [active, attempt]);
  const reload = () => {
    setState((s) => ({ ...s, ready: false, failed: false }));
    setAttempt((n) => n + 1);
  };
  return { ...state, reload };
}

// Anlegen/Übernehmen mit Zeitlimit: Nach 60 Sekunden gibt die Karte den Knopf wieder frei und sagt, was zu prüfen ist
// (das Anlegen kann im Hintergrund trotzdem fertig werden – daher erst nachsehen, dann erneut versuchen).
const LIMIT_MS = 60000;
async function withLimit(p: Promise<string>, slow: string): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve(slow), LIMIT_MS);
  });
  try {
    return await Promise.race([p.catch(() => slow), limit]);
  } finally {
    clearTimeout(timer);
  }
}

// Prüfer:in (eine Person oder keine) und Beteiligte (mehrere)
function ReviewerPeople({
  people,
  me,
  reviewer,
  onReviewer,
  involved,
  onInvolved,
  t,
  hint,
  loading,
  failed,
  onReload,
}: {
  people: PersonOption[];
  me: string;
  reviewer: string;
  onReviewer: (id: string) => void;
  involved: string[];
  onInvolved: (ids: string[]) => void;
  t: T;
  hint?: string;
  loading?: boolean;
  failed?: boolean;
  onReload?: () => void;
}) {
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "…";
  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-neutral-700">
        {t.reviewer}
        <select value={reviewer} onChange={(e) => onReviewer(e.target.value)} className={field}>
          <option value="">{loading ? t.peopleLoading : t.noReviewer}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === me ? ` (${t.meShort})` : ""}
            </option>
          ))}
        </select>
      </label>
      {failed && (
        <p className="flex flex-wrap items-center gap-2 text-[11px] text-amber-900">
          {t.peopleFailed}
          {onReload && (
            <button type="button" onClick={onReload} className="font-medium text-brand hover:underline">
              {t.peopleReload}
            </button>
          )}
        </p>
      )}
      <div className="text-xs font-medium text-neutral-700">
        {t.people}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {involved.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-normal">
              {nameOf(id)}
              <button type="button" onClick={() => onInvolved(involved.filter((x) => x !== id))} aria-label={t.removePerson} className="rounded-full hover:bg-neutral-300">
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <select
            value=""
            onChange={(e) => e.target.value && onInvolved([...involved, e.target.value])}
            className="field w-auto py-0.5 text-xs"
            aria-label={t.addPerson}
          >
            <option value="">{t.addPerson}</option>
            {people
              .filter((p) => p.id !== me && !involved.includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>
      </div>
      {hint && <p className="text-[11px] text-neutral-500">{hint}</p>}
    </div>
  );
}

const ids = (people: PersonOption[], me: string, names: string[]) => [...new Set(names.map((n) => match(people, me, n)).filter(Boolean))];

function Shell({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-brand/40 bg-brand/5 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
        {icon} {title}
      </p>
      {children}
    </div>
  );
}

function Inactive({ text }: { text: string }) {
  return (
    <p className="mt-2 flex items-center gap-1.5 rounded-md border border-neutral-200 px-3 py-2 text-xs text-neutral-500">
      <ListTodo className="h-3.5 w-3.5 shrink-0" aria-hidden /> {text}
    </p>
  );
}

function Footer({ busy, disabled, error, t, onClick, files }: { busy: boolean; disabled: boolean; error: string; t: T; onClick: () => void; files: File[] }) {
  return (
    <>
      {files.length > 0 && (
        <p className="text-xs text-neutral-600">
          <Paperclip className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden />
          {t.withFiles}: {files.map((f) => f.name || "Screenshot").join(", ")}
        </p>
      )}
      {error && <p className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || disabled} onClick={onClick} className="btn btn-primary px-3 py-1.5 text-sm disabled:opacity-50">
          {busy ? t.creating : t.create}
        </button>
        <span className="text-[11px] text-neutral-500">{t.changeHint}</span>
      </div>
    </>
  );
}

function PrioDue({ priority, due, onPriority, onDue, t, priorities }: { priority: Prio; due: string; onPriority: (p: Prio) => void; onDue: (d: string) => void; t: T; priorities: Record<string, string> }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="block text-xs font-medium text-neutral-700">
        {t.priority}
        <select value={priority} onChange={(e) => onPriority(e.target.value as Prio)} className={field}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {priorities[p]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {t.due}
        <input type="date" value={due} onChange={(e) => onDue(e.target.value)} className={field} />
      </label>
    </div>
  );
}

export function TaskDraftCard({
  draft,
  active,
  files,
  t,
  priorities,
  onCreate,
}: {
  draft: TaskDraft;
  active: boolean;
  files: File[];
  t: T;
  priorities: Record<string, string>;
  onCreate: (d: { title: string; description: string; assignee: string; assigneeName: string; due: string | null; priority: Prio; reviewer: string; people: string[] }) => Promise<string>;
}) {
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description);
  const [priority, setPriority] = useState<Prio>(draft.priority);
  const [due, setDue] = useState(draft.due ?? "");
  const { people, me, ready, failed, reload } = usePeople(active);
  const [assignee, setAssignee] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [involved, setInvolved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Lenas Namen den Kolleg:innen zuordnen, sobald die Liste da ist
  useEffect(() => {
    if (!ready) return;
    setAssignee(match(people, me, draft.for));
    setReviewer(draft.reviewer ? match(people, "", draft.reviewer) : "");
    setInvolved(ids(people, me, draft.people));
  }, [ready, people, me, draft.for, draft.reviewer, draft.people]);

  if (!active) return <Inactive text={`${t.taskProposal}: ${draft.title}`} />;
  return (
    <Shell icon={<ListTodo className="h-4 w-4 text-brand" aria-hidden />} title={t.taskTitle}>
      <label className="block text-xs font-medium text-neutral-700">
        {t.title}
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className={field} />
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {t.description}
        <textarea value={description} rows={3} maxLength={10000} onChange={(e) => setDescription(e.target.value)} className={field} />
        <GermanHint />
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {t.for}
        <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={field}>
          <option value="">{t.me}</option>
          {people
            .filter((p) => p.id !== me)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      <PrioDue priority={priority} due={due} onPriority={setPriority} onDue={setDue} t={t} priorities={priorities} />
      <ReviewerPeople people={people} me={me} reviewer={reviewer} onReviewer={setReviewer} involved={involved} onInvolved={setInvolved} t={t} loading={!ready} failed={failed} onReload={reload} />
      <Footer
        busy={busy}
        disabled={!title.trim()}
        error={error}
        t={t}
        files={files}
        onClick={async () => {
          setBusy(true);
          setError("");
          const err = await withLimit(
            onCreate({
              title,
              description,
              assignee,
              assigneeName: people.find((p) => p.id === assignee)?.name ?? "",
              due: due || null,
              priority,
              reviewer,
              people: involved,
            }),
            t.slow,
          );
          if (err) {
            setError(err);
            setBusy(false);
          }
        }}
      />
    </Shell>
  );
}

export function WichDraftCard({
  draft,
  active,
  files,
  t,
  priorities,
  onCreate,
}: {
  draft: WichDraft;
  active: boolean;
  files: File[];
  t: T;
  priorities: Record<string, string>;
  onCreate: (d: {
    title: string; description: string; due: string | null; priority: Prio; reviewer: string; people: string[];
    subtasks: { title: string; description: string; priority: Prio; due: string | null; reviewer: string; people: string[] }[];
  }) => Promise<string>;
}) {
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description);
  const [priority, setPriority] = useState<Prio>(draft.priority);
  const [due, setDue] = useState(draft.due ?? "");
  const [subtasks, setSubtasks] = useState<SubForm[]>(() =>
    draft.subtasks.map((x) => ({ title: x.title, description: x.description, priority: x.priority, due: x.due ?? "", reviewer: "", people: [] })),
  );
  const { people, me, ready, failed, reload } = usePeople(active);
  const [reviewer, setReviewer] = useState("");
  const [involved, setInvolved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready) return;
    setReviewer(draft.reviewer ? match(people, "", draft.reviewer) : "");
    setInvolved(ids(people, me, draft.people));
    // names from Olivia → colleagues, once the list is there
    setSubtasks((cur) =>
      cur.map((x, i) => {
        const d = draft.subtasks[i];
        if (!d) return x;
        return { ...x, reviewer: d.reviewer ? match(people, "", d.reviewer) : x.reviewer, people: x.people.length ? x.people : ids(people, me, d.people) };
      }),
    );
  }, [ready, people, me, draft.reviewer, draft.people, draft.subtasks]);

  const setSub = (i: number, patch: Partial<SubForm>) => setSubtasks((cur) => cur.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  if (!active) return <Inactive text={`${t.wichProposal}: ${draft.title}`} />;
  return (
    <Shell icon={<ListChecks className="h-4 w-4 text-brand" aria-hidden />} title={t.wichTitle}>
      <label className="block text-xs font-medium text-neutral-700">
        {t.title}
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className={field} />
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {t.description}
        <textarea value={description} rows={4} maxLength={10000} onChange={(e) => setDescription(e.target.value)} className={field} />
        <GermanHint />
      </label>
      <PrioDue priority={priority} due={due} onPriority={setPriority} onDue={setDue} t={t} priorities={priorities} />
      <ReviewerPeople
        people={people}
        me={me}
        reviewer={reviewer}
        onReviewer={setReviewer}
        involved={involved}
        onInvolved={setInvolved}
        t={t}
        loading={!ready}
        failed={failed}
        onReload={reload}
      />
      <div className="space-y-2">
        <p className="text-xs font-medium text-neutral-700">{t.subtasks}</p>
        {subtasks.map((s, i) => (
          <details key={i} className="rounded-md border border-neutral-200 bg-white/60 p-2 dark:border-neutral-700 dark:bg-neutral-900/40">
            <summary className="flex cursor-pointer list-none items-center gap-1">
              <span className="w-6 shrink-0 text-right font-mono text-[11px] text-neutral-500">.{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.title || t.subtaskNoTitle}</span>
              <span className="shrink-0 text-[11px] text-neutral-500">{t.subtaskEdit}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setSubtasks(subtasks.filter((_, k) => k !== i));
                }}
                aria-label={t.removeSubtask}
                className="rounded p-1 text-neutral-500 hover:bg-neutral-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </summary>
            <div className="mt-2 space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                {t.title}
                <input value={s.title} maxLength={200} onChange={(e) => setSub(i, { title: e.target.value })} className={field} />
              </label>
              <label className="block text-xs font-medium text-neutral-700">
                {t.description}
                <textarea value={s.description} rows={3} maxLength={10000} onChange={(e) => setSub(i, { description: e.target.value })} className={field} />
              </label>
              <PrioDue priority={s.priority} due={s.due} onPriority={(p) => setSub(i, { priority: p })} onDue={(d) => setSub(i, { due: d })} t={t} priorities={priorities} />
              <ReviewerPeople
                people={people}
                me={me}
                reviewer={s.reviewer}
                onReviewer={(r) => setSub(i, { reviewer: r })}
                involved={s.people}
                onInvolved={(p) => setSub(i, { people: p })}
                t={t}
                loading={!ready}
              />
            </div>
          </details>
        ))}
        {subtasks.length < 10 && (
          <button
            type="button"
            onClick={() => setSubtasks([...subtasks, { title: "", description: "", priority, due: "", reviewer: "", people: involved }])}
            className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden /> {t.addSubtask}
          </button>
        )}
        {subtasks.length > 0 && <p className="text-[11px] text-neutral-500">{t.subtaskHint}</p>}
      </div>
      <Footer
        busy={busy}
        disabled={!title.trim()}
        error={error}
        t={t}
        files={files}
        onClick={async () => {
          setBusy(true);
          setError("");
          const err = await withLimit(
            onCreate({
              title, description, due: due || null, priority, reviewer, people: involved,
              subtasks: subtasks.filter((x) => x.title.trim()).map((x) => ({ ...x, due: x.due || null })),
            }),
            t.slow,
          );
          if (err) {
            setError(err);
            setBusy(false);
          }
        }}
      />
    </Shell>
  );
}

// ---------- Vorhandenes Ticket ändern oder kommentieren ----------
type EditPayload = {
  ticketId: string;
  key: string;
  status?: string;
  priority?: string;
  title?: string;
  description?: string;
  assignee?: string;
  reviewer?: string | null;
  due?: string | null;
  solution?: string;
  addPeople: string[];
  addSubtasks: string[];
  comment: string;
};

export function EditDraftCard({
  draft,
  active,
  t,
  statuses,
  priorities,
  onApply,
}: {
  draft: EditDraft;
  active: boolean;
  t: T;
  statuses: Record<string, string>;
  priorities: Record<string, string>;
  onApply: (d: EditPayload) => Promise<string>;
}) {
  const [ticket, setTicket] = useState<EditableTicket | null | "missing">(null);
  const { people, me, ready, failed, reload } = usePeople(active);
  const [status, setStatus] = useState(draft.status ?? "");
  const [priority, setPriority] = useState(draft.priority ?? "");
  const [title, setTitle] = useState(draft.title ?? "");
  const [description, setDescription] = useState(draft.description ?? "");
  const [due, setDue] = useState(draft.due ?? "");
  const [assignee, setAssignee] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [involved, setInvolved] = useState<string[]>([]);
  const [comment, setComment] = useState(draft.comment);
  const [subtasks, setSubtasks] = useState<string[]>(draft.addSubtasks);
  const [solution, setSolution] = useState(draft.solution ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active) return;
    let alive = true;
    ticketForEdit(draft.ticket)
      .then((x) => alive && setTicket(x ?? "missing"))
      .catch(() => alive && setTicket("missing"));
    return () => {
      alive = false;
    };
  }, [active, draft.ticket]);
  useEffect(() => {
    if (!ready) return;
    if (draft.assignee) setAssignee(match(people, "", draft.assignee));
    if (draft.reviewer !== undefined) setReviewer(isNoneName(draft.reviewer) ? "" : match(people, "", draft.reviewer));
    setInvolved(ids(people, me, draft.addPeople));
  }, [ready, people, me, draft.assignee, draft.reviewer, draft.addPeople]);

  if (!active) return <Inactive text={`${t.editProposal}: ${draft.ticket}`} />;
  if (ticket === "missing")
    return (
      <Shell icon={<PencilLine className="h-4 w-4 text-brand" aria-hidden />} title={`${t.editTitle} ${draft.ticket}`}>
        <p className="text-xs text-red-800">{t.notFound}</p>
      </Shell>
    );
  if (!ticket) return <p className="mt-2 animate-pulse text-xs text-neutral-500">{t.loading}</p>;

  const was = (v: string | null | undefined) => <span className="text-[11px] font-normal text-neutral-500"> ({t.before}: {v || "–"})</span>;
  const closingIt = (ticket.series === "IT" || ticket.series === "BUG") && status === "erledigt" && ticket.status !== "erledigt";
  return (
    <Shell
      icon={<PencilLine className="h-4 w-4 text-brand" aria-hidden />}
      title={`${t.editTitle} ${ticket.key}`}
    >
      <p className="truncate text-xs text-neutral-600">{ticket.title}</p>
      {draft.status !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.status}
          {was(statuses[ticket.status])}
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={field}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statuses[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      {closingIt && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.solution}
          <textarea value={solution} rows={2} maxLength={4000} onChange={(e) => setSolution(e.target.value)} className={field} />
        </label>
      )}
      {draft.priority !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.priority}
          {was(priorities[ticket.priority])}
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className={field}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {priorities[p]}
              </option>
            ))}
          </select>
        </label>
      )}
      {draft.title !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.title}
          <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
      )}
      {draft.description !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.description}
          <textarea value={description} rows={4} maxLength={10000} onChange={(e) => setDescription(e.target.value)} className={field} />
          <GermanHint />
        </label>
      )}
      {draft.assignee !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.responsible}
          {was(ticket.assignee?.name)}
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={field}>
            <option value="">{t.choose}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {draft.reviewer !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.reviewer}
          {was(ticket.reviewer?.name)}
          <select value={reviewer} onChange={(e) => setReviewer(e.target.value)} className={field}>
            <option value="">{t.noReviewer}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {draft.due !== undefined && (
        <label className="block text-xs font-medium text-neutral-700">
          {t.due}
          {was(ticket.due_date)}
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={field} />
        </label>
      )}
      {draft.addPeople.length > 0 && (
        <div className="text-xs font-medium text-neutral-700">
          {t.addPeople}
          <div className="mt-1 flex flex-wrap gap-1">
            {involved.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-normal">
                {people.find((p) => p.id === id)?.name ?? "…"}
                <button type="button" onClick={() => setInvolved(involved.filter((x) => x !== id))} aria-label={t.removePerson} className="rounded-full hover:bg-neutral-300">
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
      {draft.addSubtasks.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-neutral-700">{t.addSubtasks}</p>
          {subtasks.map((s, k) => (
            <div key={k} className="flex items-center gap-1">
              <input
                value={s}
                maxLength={200}
                onChange={(e) => setSubtasks(subtasks.map((x, n) => (n === k ? e.target.value : x)))}
                className={field + " mt-0"}
              />
              <button type="button" onClick={() => setSubtasks(subtasks.filter((_, n) => n !== k))} aria-label={t.removeSubtask} className="rounded p-1 text-neutral-500 hover:bg-neutral-200">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
      <label className="block text-xs font-medium text-neutral-700">
        {t.comment}
        <textarea value={comment} rows={2} maxLength={10000} onChange={(e) => setComment(e.target.value)} placeholder={t.commentPh} className={field} />
      </label>
      {error && <p className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            const err = await withLimit(onApply({
              ticketId: ticket.id,
              key: ticket.key,
              status: draft.status !== undefined && status !== ticket.status ? status : undefined,
              priority: draft.priority !== undefined && priority !== ticket.priority ? priority : undefined,
              title: draft.title !== undefined && title.trim() && title !== ticket.title ? title : undefined,
              description: draft.description !== undefined && description !== ticket.description ? description : undefined,
              assignee: draft.assignee !== undefined && assignee && assignee !== ticket.assignee?.id ? assignee : undefined,
              reviewer: draft.reviewer !== undefined && reviewer !== (ticket.reviewer?.id ?? "") ? reviewer || null : undefined,
              due: draft.due !== undefined && due !== (ticket.due_date ?? "") ? due || null : undefined,
              solution: closingIt && solution.trim() ? solution : undefined,
              addPeople: involved,
              addSubtasks: subtasks.map((x) => x.trim()).filter(Boolean),
              comment,
            }), t.slow);
            if (err) {
              setError(err);
              setBusy(false);
            }
          }}
          className="btn btn-primary px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {busy ? t.applying : t.apply}
        </button>
        <span className="text-[11px] text-neutral-500">{t.editHint}</span>
      </div>
    </Shell>
  );
}
