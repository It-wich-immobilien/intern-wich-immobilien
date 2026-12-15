"use client";
// Answer buttons for one question (WICH-26.1, rules A1/A2): "Ja" and a choice are one tap;
// "Ja, mit Zusatz", "Nein" and "Rückfrage" open a text field that must not be empty.
import { useState } from "react";
import { Check, CircleHelp, Loader2, MessageSquarePlus, X } from "lucide-react";
import { answerQuestion } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";

type T = { yes: string; yesNote: string; no: string; followup: string; notePh: string; noPh: string; followupPh: string; send: string; cancel: string };
type Open = null | "ja_zusatz" | "nein" | "rueckfrage";

export function AnswerBox({ id, back, choices, withFollowup = true, t }: { id: string; back: string; choices: string[]; withFollowup?: boolean; t: T }) {
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const hidden = (kind: string) => (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="kind" value={kind} />
    </>
  );
  const tap = (kind: string, text: string | null, label: string, primary = false) => (
    <form action={answerQuestion} onSubmit={() => setBusy(true)} key={`${kind}-${text ?? ""}`}>
      {hidden(kind)}
      {text !== null && <input type="hidden" name="text" value={text} />}
      <button type="submit" disabled={busy} className={`btn ${primary ? "btn-primary" : "btn-secondary"} min-h-11 px-4 py-2.5 text-base`}>
        {primary && <Check className="h-5 w-5" aria-hidden />} {label}
      </button>
    </form>
  );
  const toggle = (k: Exclude<Open, null>, label: string, Icon: typeof X) => (
    <button
      type="button"
      onClick={() => setOpen(open === k ? null : k)}
      aria-expanded={open === k}
      className={`btn btn-secondary min-h-11 px-4 py-2.5 text-base ${open === k ? "ring-2 ring-brand" : ""}`}
    >
      <Icon className="h-5 w-5" aria-hidden /> {label}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {tap("ja", null, t.yes, true)}
        {choices.map((c) => tap("auswahl", c, c))}
        {toggle("ja_zusatz", t.yesNote, MessageSquarePlus)}
        {toggle("nein", t.no, X)}
        {withFollowup && toggle("rueckfrage", t.followup, CircleHelp)}
      </div>
      {open && (
        <form action={answerQuestion} onSubmit={() => setBusy(true)} className="space-y-2">
          {hidden(open)}
          <textarea
            name="text"
            rows={3}
            required
            autoFocus
            placeholder={open === "nein" ? t.noPh : open === "rueckfrage" ? t.followupPh : t.notePh}
            className="field block w-full"
          />
          <GermanHint />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn btn-primary px-4 py-2.5">
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {t.send}
            </button>
            <button type="button" onClick={() => setOpen(null)} className="btn btn-ghost px-3 py-2.5">
              {t.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
