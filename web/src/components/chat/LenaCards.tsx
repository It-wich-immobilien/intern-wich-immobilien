"use client";
// Karten von Lena im KI-Chat (WICH-8): Vorschau für eine Aufgabe (AUF) oder ein WICH-Ticket.
// Alles änderbar; angelegt wird erst mit „Anlegen“. Nur die neueste Karte ist aktiv.
// Für wen: Auswahl aus den aktiven Kolleg:innen (wie im Formular „Neue Aufgabe“); Lenas Vorschlag ist vorausgewählt.
import { useEffect, useState, type ReactNode } from "react";
import { ListChecks, ListTodo, Paperclip, Plus, X } from "lucide-react";
import { PRIORITIES } from "@/lib/tickets/types";
import { chatPeople } from "@/lib/ai/lenaActions";
import type { TaskDraft, WichDraft } from "@/lib/ai/ticketDraft";
import type { PersonOption } from "@/lib/tickets/people";
import type { Messages } from "@/i18n/config";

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
  onCreate: (d: { title: string; description: string; assignee: string; assigneeName: string; due: string | null; priority: Prio }) => Promise<string>;
}) {
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description);
  const [priority, setPriority] = useState<Prio>(draft.priority);
  const [due, setDue] = useState(draft.due ?? "");
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [me, setMe] = useState("");
  const [assignee, setAssignee] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active) return;
    let alive = true;
    chatPeople()
      .then((r) => {
        if (!alive) return;
        setPeople(r.people);
        setMe(r.me);
        setAssignee(match(r.people, r.me, draft.for));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [active, draft.for]);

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
      <Footer
        busy={busy}
        disabled={!title.trim()}
        error={error}
        t={t}
        files={files}
        onClick={async () => {
          setBusy(true);
          setError("");
          const err = await onCreate({
            title,
            description,
            assignee,
            assigneeName: people.find((p) => p.id === assignee)?.name ?? "",
            due: due || null,
            priority,
          });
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
  onCreate: (d: { title: string; description: string; due: string | null; priority: Prio; subtasks: string[] }) => Promise<string>;
}) {
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description);
  const [priority, setPriority] = useState<Prio>(draft.priority);
  const [due, setDue] = useState(draft.due ?? "");
  const [subtasks, setSubtasks] = useState<string[]>(draft.subtasks);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
      </label>
      <PrioDue priority={priority} due={due} onPriority={setPriority} onDue={setDue} t={t} priorities={priorities} />
      <div className="space-y-1">
        <p className="text-xs font-medium text-neutral-700">{t.subtasks}</p>
        {subtasks.map((s, i) => (
          <div key={i} className="flex items-center gap-1">
            <span className="w-6 shrink-0 text-right font-mono text-[11px] text-neutral-500">.{i + 1}</span>
            <input
              value={s}
              maxLength={200}
              onChange={(e) => setSubtasks(subtasks.map((x, k) => (k === i ? e.target.value : x)))}
              className="field block w-full py-1 text-sm"
            />
            <button type="button" onClick={() => setSubtasks(subtasks.filter((_, k) => k !== i))} aria-label={t.removeSubtask} className="rounded p-1 text-neutral-500 hover:bg-neutral-200">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        ))}
        {subtasks.length < 10 && (
          <button type="button" onClick={() => setSubtasks([...subtasks, ""])} className="inline-flex items-center gap-1 text-xs text-brand hover:underline">
            <Plus className="h-3.5 w-3.5" aria-hidden /> {t.addSubtask}
          </button>
        )}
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
          const err = await onCreate({ title, description, due: due || null, priority, subtasks: subtasks.filter((x) => x.trim()) });
          if (err) {
            setError(err);
            setBusy(false);
          }
        }}
      />
    </Shell>
  );
}
