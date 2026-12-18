"use client";
// One point of the review checklist for the reviewer (WICH-28, Caleb 18.12.):
//   ✓ "Passt" – one tap, a comment if you like
//   ✗ "Passt nicht" – only with a comment (it goes into the reason when sending back)
import { useState } from "react";
import { Check, MessageSquarePlus, RotateCcw, X } from "lucide-react";
import { setCheck } from "@/lib/tickets/checks";

type T = { ok: string; notOk: string; undo: string; notePh: string; noteNeeded: string; noteAdd: string; noteSave: string; cancel: string };

export function CheckMark({ id, ticketKey, result, note, t }: {
  id: string; ticketKey: string; result: "ok" | "nicht_ok" | null; note: string | null; t: T;
}) {
  const [open, setOpen] = useState<null | "ok" | "nicht_ok">(null);
  const [empty, setEmpty] = useState(false);
  const hidden = (r: string) => (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="key" value={ticketKey} />
      <input type="hidden" name="result" value={r} />
    </>
  );

  if (open) {
    const must = open === "nicht_ok";
    return (
      <form
        action={setCheck}
        className="mt-2 space-y-2 pl-5"
        onSubmit={(e) => {
          const v = String(new FormData(e.currentTarget).get("note") ?? "").trim();
          if (must && !v) {
            e.preventDefault();
            setEmpty(true);
            e.currentTarget.querySelector("textarea")?.focus();
          }
        }}
      >
        {hidden(open)}
        <textarea name="note" rows={2} maxLength={500} autoFocus defaultValue={open === result ? (note ?? "") : ""}
          placeholder={t.notePh} className="field block w-full text-sm" onInput={() => setEmpty(false)} />
        {empty && <p className="text-xs text-red-700" role="alert">{t.noteNeeded}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={`btn px-3 py-1 text-xs text-white ${must ? "bg-red-700 hover:bg-red-800" : "bg-green-700 hover:bg-green-800"}`}>
            {must ? <X className="h-3.5 w-3.5" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />} {must ? t.notOk : t.ok} · {t.noteSave}
          </button>
          <button type="button" onClick={() => { setOpen(null); setEmpty(false); }} className="btn btn-secondary px-3 py-1 text-xs">{t.cancel}</button>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-2 flex flex-wrap gap-2 pl-5">
      {result === "ok" ? (
        <>
          <form action={setCheck}>
            {hidden("")}
            <button type="submit" aria-pressed className="btn bg-green-700 px-3 py-1 text-xs text-white">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {t.ok} · {t.undo}
            </button>
          </form>
          <button type="button" onClick={() => setOpen("ok")} className="btn btn-secondary px-3 py-1 text-xs">
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden /> {t.noteAdd}
          </button>
        </>
      ) : (
        <form action={setCheck}>
          {hidden("ok")}
          <button type="submit" className="btn btn-secondary px-3 py-1 text-xs">
            <Check className="h-3.5 w-3.5" aria-hidden /> {t.ok}
          </button>
        </form>
      )}
      {result === "nicht_ok" ? (
        <form action={setCheck}>
          {hidden("")}
          <button type="submit" aria-pressed className="btn bg-red-700 px-3 py-1 text-xs text-white">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {t.notOk} · {t.undo}
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen("nicht_ok")} className="btn btn-secondary px-3 py-1 text-xs">
          <X className="h-3.5 w-3.5" aria-hidden /> {t.notOk}
        </button>
      )}
    </div>
  );
}
