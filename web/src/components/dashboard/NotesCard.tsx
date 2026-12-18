// "Meine Notizen" on the dashboard: sticky notes only I can see. Each note has a colour (rot = wichtig → shown first),
// can be edited (typo, add something), gets an optional reminder (the bell rings at that time), can become a task
// ("Als Aufgabe") or be deleted. No "done" – a note is not a task.
// Works without extra JavaScript: every button is a small form (server actions in lib/notes/actions.ts).
// The "Bearbeiten"/"Erinnern" panels get a key with updated_at: after saving, the note changed → the panel closes.
import Link from "next/link";
import { BellRing, ListPlus, NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import type { getMessages } from "@/i18n/server";
import { addNote, deleteNote, editNote, setNoteColor, setReminder } from "@/lib/notes/actions";
import { NOTE_COLORS, NOTE_STYLE, type NoteColor } from "@/lib/notes/colors";

export type Note = { id: string; title: string | null; body: string; updated_at: string; remind_at: string | null; reminded_at: string | null; created_at: string; color: NoteColor | null };
type M = Awaited<ReturnType<typeof getMessages>>["t"]["today"]["notes"];

export function NotesCard({ notes, t, locale }: { notes: Note[]; t: M; locale: string }) {
  // important (red) first, then newest first
  const list = [...notes].sort(
    (a, b) => Number(b.color === "rot") - Number(a.color === "rot") || b.created_at.localeCompare(a.created_at),
  );
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const now = Date.now();
  const when = (iso: string) =>
    new Date(iso).toLocaleString(dl, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const local = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 16).replace(" ", "T");
  const action = "inline-flex items-center gap-1 hover:text-brand";

  return (
    <section id="notizen" className="card scroll-mt-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <NotebookPen className="h-5 w-5 text-neutral-500" aria-hidden /> {t.title}
      </h2>
      <p className="mt-0.5 text-xs text-neutral-500">{t.hint}</p>

      <form action={addNote} className="mt-3 space-y-2">
        <input name="title" maxLength={120} placeholder={t.titlePh} className="field w-full py-1.5 font-medium" />
        <div className="flex items-start gap-2">
          {/* Enter = new line; save with the + button */}
          <textarea name="body" required maxLength={2000} rows={2} placeholder={t.placeholder} className="field min-w-0 flex-1 py-1.5" />
          {/* no "please write in German" hint: notes are private (Caleb, 09.12.2026) */}
          <button type="submit" className="btn btn-primary px-3" aria-label={t.add} title={t.add}>
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-500">
          <span className="flex items-center gap-1.5" role="radiogroup" aria-label={t.color}>
            {NOTE_COLORS.map((c) => (
              <label key={c} title={t.colors[c]} className="cursor-pointer">
                <input type="radio" name="color" value={c} defaultChecked={c === "gelb"} className="peer sr-only" />
                <span className={`block h-4 w-4 rounded-full ring-offset-1 peer-checked:ring-2 peer-checked:ring-neutral-500 peer-focus-visible:ring-2 peer-focus-visible:ring-brand ${NOTE_STYLE[c].dot}`} />
                <span className="sr-only">{t.colors[c]}</span>
              </label>
            ))}
          </span>
          <label className="flex items-center gap-2">
            <BellRing className="h-3.5 w-3.5" aria-hidden /> {t.remindAt}
            <input type="datetime-local" name="remind" className="field py-1 text-xs" />
          </label>
        </div>
      </form>

      {list.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">{t.empty}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {list.map((n) => {
            const c: NoteColor = n.color ?? "gelb";
            const due = n.remind_at && new Date(n.remind_at).getTime() <= now;
            return (
              <li key={n.id} className={`rounded-lg border-l-4 p-3 shadow-sm ${NOTE_STYLE[c].note}`}>
                {c === "rot" && <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-red-800">{t.important}</p>}
                {n.title && <p className="mb-0.5 break-words font-semibold text-neutral-900">{n.title}</p>}
                <p className="whitespace-pre-wrap break-words text-sm text-neutral-900">{n.body}</p>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
                  {n.remind_at && (
                    <span className={"inline-flex items-center gap-1 " + (due ? "font-medium text-amber-800" : "")}>
                      <BellRing className="h-3 w-3" aria-hidden /> {due ? t.due : ""} {when(n.remind_at)}
                    </span>
                  )}

                  {/* edit text */}
                  <details key={`e${n.updated_at}`} className="open:basis-full">
                    <summary className={`${action} cursor-pointer list-none`}>
                      <Pencil className="h-3 w-3" aria-hidden /> {t.edit}
                    </summary>
                    <form action={editNote} className="mt-2 space-y-2">
                      <input type="hidden" name="id" value={n.id} />
                      <input name="title" maxLength={120} defaultValue={n.title ?? ""} placeholder={t.titlePh} className="field w-full py-1.5 text-sm font-medium" />
                      <textarea name="body" required maxLength={2000} defaultValue={n.body} rows={3} className="field w-full py-1.5 text-sm" />
                      <button type="submit" className="btn btn-secondary px-2 py-0.5 text-xs">
                        {t.save}
                      </button>
                    </form>
                  </details>

                  {/* reminder */}
                  <details key={`r${n.updated_at}`} className="open:basis-full">
                    <summary className={`${action} cursor-pointer list-none`}>
                      <BellRing className="h-3 w-3" aria-hidden /> {n.remind_at ? t.change : t.remind}
                    </summary>
                    <form action={setReminder} className="mt-1 flex items-center gap-1">
                      <input type="hidden" name="id" value={n.id} />
                      <input type="datetime-local" name="remind" defaultValue={n.remind_at ? local(n.remind_at) : ""} className="field py-0.5 text-xs" />
                      <button type="submit" className="btn btn-secondary px-2 py-0.5 text-xs">
                        {t.save}
                      </button>
                    </form>
                  </details>

                  <Link href={`/aufgaben/neu?titel=${encodeURIComponent((n.title || n.body).slice(0, 200))}`} className={action}>
                    <ListPlus className="h-3 w-3" aria-hidden /> {t.toTask}
                  </Link>

                  {/* colour */}
                  <form action={setNoteColor} className="flex items-center gap-1" aria-label={t.color}>
                    <input type="hidden" name="id" value={n.id} />
                    {NOTE_COLORS.map((x) => (
                      <button
                        key={x}
                        type="submit"
                        name="color"
                        value={x}
                        title={t.colors[x]}
                        aria-label={t.colors[x]}
                        aria-pressed={x === c}
                        className={`h-3.5 w-3.5 rounded-full ${NOTE_STYLE[x].dot} ${x === c ? "ring-2 ring-neutral-500 ring-offset-1" : "opacity-60 hover:opacity-100"}`}
                      />
                    ))}
                  </form>

                  <form action={deleteNote} className="ml-auto">
                    <input type="hidden" name="id" value={n.id} />
                    <button type="submit" className="inline-flex items-center gap-1 text-neutral-500 hover:text-red-700" title={t.delete}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> {t.delete}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
