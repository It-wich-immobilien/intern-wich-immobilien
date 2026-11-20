// "Meine Notizen" on the dashboard: quick notes only I can see. Optional "Erinnern am …" → the bell reminds me
// at that time. Tick off, delete, or turn a note into a proper task ("Als Aufgabe").
// Works without extra JavaScript: every button is a small form (server actions in lib/notes/actions.ts).
import Link from "next/link";
import { BellRing, Check, ListPlus, NotebookPen, Plus, X } from "lucide-react";
import type { getMessages } from "@/i18n/server";
import { addNote, deleteNote, setReminder, toggleNote } from "@/lib/notes/actions";

export type Note = { id: string; body: string; remind_at: string | null; reminded_at: string | null; done_at: string | null; created_at: string };
type M = Awaited<ReturnType<typeof getMessages>>["t"]["today"]["notes"];

export function NotesCard({ notes, t, locale }: { notes: Note[]; t: M; locale: string }) {
  const open = notes.filter((n) => !n.done_at);
  const done = notes.filter((n) => n.done_at).slice(0, 10);
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const now = Date.now();
  const when = (iso: string) =>
    new Date(iso).toLocaleString(dl, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const local = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 16).replace(" ", "T");

  return (
    <section id="notizen" className="card scroll-mt-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <NotebookPen className="h-5 w-5 text-neutral-500" aria-hidden /> {t.title}
      </h2>
      <p className="mt-0.5 text-xs text-neutral-500">{t.hint}</p>

      <form action={addNote} className="mt-3 space-y-2">
        <div className="flex gap-2">
          <input name="body" required maxLength={2000} placeholder={t.placeholder} className="field min-w-0 flex-1 py-1.5" />
          <button type="submit" className="btn btn-primary px-3" aria-label={t.add} title={t.add}>
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs text-neutral-500">
          <BellRing className="h-3.5 w-3.5" aria-hidden /> {t.remindAt}
          <input type="datetime-local" name="remind" className="field py-1 text-xs" />
        </label>
      </form>

      {open.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">{t.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-neutral-100">
          {open.map((n) => {
            const due = n.remind_at && new Date(n.remind_at).getTime() <= now;
            return (
              <li key={n.id} className="group flex items-start gap-2 py-2">
                <form action={toggleNote}>
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="done" value="1" />
                  <button type="submit" aria-label={t.done} title={t.done} className="mt-0.5 grid h-4 w-4 place-items-center rounded border border-neutral-300 hover:border-brand" />
                </form>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap break-words text-sm">{n.body}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                    {n.remind_at && (
                      <span className={"inline-flex items-center gap-1 " + (due ? "font-medium text-amber-700" : "")}>
                        <BellRing className="h-3 w-3" aria-hidden /> {due ? t.due : ""} {when(n.remind_at)}
                      </span>
                    )}
                    <details className="inline">
                      <summary className="cursor-pointer list-none hover:text-brand">{n.remind_at ? t.change : t.remind}</summary>
                      <form action={setReminder} className="mt-1 flex items-center gap-1">
                        <input type="hidden" name="id" value={n.id} />
                        <input type="datetime-local" name="remind" defaultValue={n.remind_at ? local(n.remind_at) : ""} className="field py-0.5 text-xs" />
                        <button type="submit" className="btn btn-secondary px-2 py-0.5 text-xs">
                          {t.save}
                        </button>
                      </form>
                    </details>
                    <Link href={`/aufgaben/neu?titel=${encodeURIComponent(n.body.slice(0, 200))}`} className="inline-flex items-center gap-1 hover:text-brand">
                      <ListPlus className="h-3 w-3" aria-hidden /> {t.toTask}
                    </Link>
                  </div>
                </div>
                <form action={deleteNote}>
                  <input type="hidden" name="id" value={n.id} />
                  <button type="submit" aria-label={t.delete} title={t.delete} className="text-neutral-300 hover:text-red-600">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}

      {done.length > 0 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-xs text-neutral-500">{t.doneList.replace("{n}", String(done.length))}</summary>
          <ul className="mt-1 space-y-1">
            {done.map((n) => (
              <li key={n.id} className="flex items-center gap-2 text-neutral-400">
                <form action={toggleNote}>
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="done" value="0" />
                  <button type="submit" aria-label={t.reopen} title={t.reopen} className="grid h-4 w-4 place-items-center rounded border border-green-500 bg-green-500 text-white">
                    <Check className="h-3 w-3" aria-hidden />
                  </button>
                </form>
                <span className="min-w-0 flex-1 truncate line-through">{n.body}</span>
                <form action={deleteNote}>
                  <input type="hidden" name="id" value={n.id} />
                  <button type="submit" aria-label={t.delete} className="hover:text-red-600">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
