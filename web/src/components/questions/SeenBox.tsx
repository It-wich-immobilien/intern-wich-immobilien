"use client";
// "Gesehen" + "Rückfrage" as two real buttons (WICH-26.1). Used for an info (recipient) and for an answer
// (the person who asked). "Rückfrage" closes it and opens a new question to the other side ("Es geht um: …").
import { useState } from "react";
import { CheckCheck, CircleHelp } from "lucide-react";
import { answerQuestion, markSeen } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";
import { PendingButton } from "./PendingButton";

type T = { seen: string; followup: string; followupPh: string; send: string; cancel: string };

export function SeenBox({ id, back, t }: { id: string; back: string; t: T }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={markSeen}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={back} />
          <PendingButton className="btn btn-primary min-h-11 px-4 py-2.5 text-base">
            <CheckCheck className="h-5 w-5" aria-hidden /> {t.seen}
          </PendingButton>
        </form>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className={`btn btn-secondary min-h-11 px-4 py-2.5 text-base ${open ? "ring-2 ring-brand" : ""}`}
        >
          <CircleHelp className="h-5 w-5" aria-hidden /> {t.followup}
        </button>
      </div>
      {open && (
        <form action={answerQuestion} className="space-y-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="kind" value="rueckfrage" />
          <textarea name="text" rows={3} required autoFocus placeholder={t.followupPh} className="field block w-full" />
          <GermanHint />
          <div className="flex gap-2">
            <PendingButton>{t.send}</PendingButton>
            <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost px-3 py-2.5">
              {t.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
