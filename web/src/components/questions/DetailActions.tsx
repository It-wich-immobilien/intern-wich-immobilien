"use client";
// The buttons at the bottom of an opened item on "Bei mir" (WICH-26.1), in the management's look (tickets.css: t-unten, kn, feld).
//   answer   – Ja · answers to tap · Ja, mit Zusatz · Nein · Rückfrage (the last three open a text field that must not be empty)
//   seen     – Gesehen · Rückfrage (info, or an answer that arrived)
//   followup – answer the follow-up question of the other side
//   undo     – "Ja" became "Nein" after booking: Gekündigt melden · Ist zurückgegeben · Geht nicht zurück
//   change   – the person asked can change the answer at any time (both answers stay with date)
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { answerFollowup, answerQuestion, bookPurchase, markSeen, undoPurchase } from "@/lib/questions/actions";

export type ActionMode = "answer" | "seen" | "book" | "followup" | "undo" | "change" | "none";
type T = {
  yes: string; yesNote: string; no: string; followup: string; notePh: string; noPh: string; followupPh: string; followupAfterPh: string;
  followupAnswerPh: string; send: string; cancel: string; seen: string; changeAnswer: string; bought: string;
  undo: { gekuendigt: string; zurueckgegeben: string; bleibt: string };
};

function Kn({ children, primary = false }: { children: React.ReactNode; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`kn${primary ? " h" : ""}`}>
      {children}
    </button>
  );
}

export function DetailActions({
  mode, id, back, choices = [], isInfo = false, purchase, t,
}: {
  mode: ActionMode; id: string; back: string; choices?: string[]; isInfo?: boolean;
  purchase?: { id: string; recurring: boolean } | null; t: T;
}) {
  const [open, setOpen] = useState<null | "ja_zusatz" | "nein" | "rueckfrage" | "change">(null);
  if (mode === "none") return null;
  const hidden = (kind?: string) => (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {kind && <input type="hidden" name="kind" value={kind} />}
    </>
  );

  // a text field is open: write, then send or cancel
  if (open && open !== "change") {
    const ph = open === "nein" ? t.noPh : open === "ja_zusatz" ? t.notePh : mode === "seen" || mode === "book" ? (isInfo ? t.followupPh : t.followupAfterPh) : t.followupPh;
    return (
      <form action={answerQuestion} className="t-unten">
        {hidden(open)}
        <textarea name="text" rows={3} required autoFocus placeholder={ph} className="feld" />
        <div className="reihe">
          <Kn primary>{t.send}</Kn>
          <button type="button" className="kn t" onClick={() => setOpen(null)}>
            {t.cancel}
          </button>
        </div>
      </form>
    );
  }

  if (mode === "followup") {
    return (
      <form action={answerFollowup} className="t-unten">
        {hidden()}
        <textarea name="text" rows={3} required placeholder={t.followupAnswerPh} className="feld" />
        <Kn primary>{t.send}</Kn>
      </form>
    );
  }

  if (mode === "undo" && purchase) {
    const results = (purchase.recurring ? ["gekuendigt"] : ["zurueckgegeben", "bleibt"]) as ("gekuendigt" | "zurueckgegeben" | "bleibt")[];
    return (
      <div className="t-unten wahl">
        <div className="reihe">
          {results.map((r, i) => (
            <form action={undoPurchase} key={r}>
              <input type="hidden" name="id" value={purchase.id} />
              <input type="hidden" name="result" value={r} />
              <input type="hidden" name="back" value={back} />
              <Kn primary={i === 0}>{t.undo[r]}</Kn>
            </form>
          ))}
        </div>
      </div>
    );
  }

  // screen 1-20: the purchase was approved → "Ist gekauft" (closes it) or Rückfrage
  if (mode === "book" && purchase) {
    return (
      <div className="t-unten wahl">
        <div className="reihe">
          <form action={bookPurchase}>
            <input type="hidden" name="id" value={purchase.id} />
            <input type="hidden" name="back" value={back} />
            <Kn primary>{t.bought}</Kn>
          </form>
          <button type="button" className="kn" onClick={() => setOpen("rueckfrage")}>
            {t.followup}
          </button>
        </div>
      </div>
    );
  }

  if (mode === "seen") {
    return (
      <div className="t-unten wahl">
        <div className="reihe">
          <form action={markSeen}>
            {hidden()}
            <Kn primary>{t.seen}</Kn>
          </form>
          <button type="button" className="kn" onClick={() => setOpen("rueckfrage")}>
            {t.followup}
          </button>
        </div>
      </div>
    );
  }

  // answer (or change the answer)
  if (mode === "change" && open !== "change") {
    return (
      <div className="t-unten">
        <button type="button" className="kn t" onClick={() => setOpen("change")}>
          {t.changeAnswer}
        </button>
      </div>
    );
  }
  return (
    <div className="t-unten wahl">
      <div className="reihe">
        <form action={answerQuestion}>
          {hidden("ja")}
          <Kn primary>{t.yes}</Kn>
        </form>
        {choices.map((c) => (
          <form action={answerQuestion} key={c}>
            {hidden("auswahl")}
            <input type="hidden" name="text" value={c} />
            <Kn>{c}</Kn>
          </form>
        ))}
        <button type="button" className="kn" onClick={() => setOpen("ja_zusatz")}>
          {t.yesNote}
        </button>
        <button type="button" className="kn" onClick={() => setOpen("nein")}>
          {t.no}
        </button>
        {mode === "answer" && (
          <button type="button" className="kn" onClick={() => setOpen("rueckfrage")}>
            {t.followup}
          </button>
        )}
      </div>
    </div>
  );
}
