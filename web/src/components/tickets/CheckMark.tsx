"use client";
// One point of the review checklist for the reviewer (WICH-28, Caleb 18.12.), symbols only:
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
            {must ? <X className="h-3.5 w-3.5" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />} {t.noteSave}
          </button>
          <button type="button" onClick={() => { setOpen(null); setEmpty(false); }} className="btn btn-secondary px-3 py-1 text-xs">{t.cancel}</button>
        </div>
      </form>
    );
  }

  // symbols only (Caleb 18.12.): green ✓ and red ✗; tapping the marked one again resets it
  const sym = (r: "ok" | "nicht_ok", on: boolean) => {
    const green = r === "ok";
    const cls = `grid h-9 w-14 place-items-center rounded-lg border-2 transition-colors ${
      green
        ? on ? "border-green-700 bg-green-700 text-white" : "border-green-700 text-green-700 hover:bg-green-50"
        : on ? "border-red-700 bg-red-700 text-white" : "border-red-700 text-red-700 hover:bg-red-50"
    }`;
    const label = `${green ? t.ok : t.notOk}${on ? ` · ${t.undo}` : ""}`;
    const icon = green ? <Check className="h-5 w-5" aria-hidden /> : <X className="h-5 w-5" aria-hidden />;
    // ✗ (not yet marked) first asks for the comment
    if (!green && !on) {
      return <button type="button" onClick={() => setOpen("nicht_ok")} className={cls} aria-label={label} title={label}>{icon}</button>;
    }
    return (
      <form action={setCheck}>
        {hidden(on ? "" : r)}
        <button type="submit" aria-pressed={on} className={cls} aria-label={label} title={label}>{icon}</button>
      </form>
    );
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 pl-5">
      {sym("ok", result === "ok")}
      {sym("nicht_ok", result === "nicht_ok")}
      {result === "ok" && (
        <button type="button" onClick={() => setOpen("ok")} className="grid h-9 w-9 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100"
          aria-label={t.noteAdd} title={t.noteAdd}>
          <MessageSquarePlus className="h-5 w-5" aria-hidden />
        </button>
      )}
      {result && (
        // go back: the point is open again (Caleb 18.12.)
        <form action={setCheck}>
          {hidden("")}
          <button type="submit" className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-neutral-600 hover:bg-neutral-100" title={t.undo}>
            <RotateCcw className="h-4 w-4" aria-hidden /> {t.undo}
          </button>
        </form>
      )}
    </div>
  );
}
