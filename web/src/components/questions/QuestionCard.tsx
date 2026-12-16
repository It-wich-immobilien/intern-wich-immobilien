// One question as a card (WICH-26.1). Shows what the viewer can do now:
//   asked person, open      → answer buttons (suggestion first)
//   asker, follow-up open   → answer the follow-up question
//   asker, answered         → the answer + "Gesehen"
//   otherwise               → read only; the person asked can still change the answer (rule A9)
import Link from "next/link";
import type { Messages } from "@/i18n/config";
import { AnswerBox } from "./AnswerBox";
import { SeenBox } from "./SeenBox";
import { answerFollowup, undoPurchase } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";
import { PendingButton } from "./PendingButton";
import { personName, qTicket, questionWith, type Question } from "./types";
import { CircleHelp, Info, Lightbulb, MessageSquareReply, RotateCcw, Scale, Undo2 } from "lucide-react";

type TQ = Messages["questions"];

export function QuestionCard({ q, me, back, t, fmt, showTicket = true }: { q: Question; me: string; back: string; t: TQ; fmt: (d: string) => string; showTicket?: boolean }) {
  const ticket = qTicket(q);
  const withMe = questionWith(q) === me;
  const iAsked = q.asked_by === me;
  const iAmAsked = q.asked_to === me;
  const isInfo = q.kind === "info";
  const purchase = Array.isArray(q.purchase) ? q.purchase[0] : (q.purchase ?? null);
  const answerLabel = q.answer_kind ? (q.answer_kind === "auswahl" ? q.answer_text : t.kinds[q.answer_kind]) : null;
  const tone =
    q.status === "erledigt" ? "border-neutral-200" : withMe ? "border-brand/50 ring-1 ring-brand/20" : "border-neutral-200";
  const boxT = { yes: t.yes, yesNote: t.yesNote, no: t.no, followup: t.followup, notePh: t.notePh, noPh: t.noPh, followupPh: t.followupPh, send: t.send, cancel: t.cancel };

  return (
    <article id={`f-${q.id}`} className={`card scroll-mt-24 space-y-3 border p-4 md:p-5 ${tone}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
        {showTicket && ticket && (
          <Link href={`/tickets/${ticket.key}`} className="rounded-md border border-brand/40 px-2 py-0.5 font-semibold text-brand hover:bg-brand/5">
            {ticket.key}
          </Link>
        )}
        <span>{iAsked ? t.to.replace("{name}", personName(q.askee)) : t.from.replace("{name}", personName(q.asker))}</span>
        <span>· {t.since.replace("{date}", fmt(q.with_since))}</span>
        {q.kind !== "frage" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 font-semibold text-brand">
            {isInfo ? <Info className="h-3.5 w-3.5" aria-hidden /> : <Scale className="h-3.5 w-3.5" aria-hidden />} {t.kindBadge[q.kind]}
          </span>
        )}
        <span className="ml-auto rounded-full bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
          {isInfo && q.status === "offen" ? t.statusInfoUnread : t.status[q.status]}
        </span>
      </div>

      <h3 className="text-lg font-semibold leading-snug">{q.title}</h3>
      {q.short_text && <p className="whitespace-pre-wrap text-neutral-700 dark:text-neutral-300">{q.short_text}</p>}

      {q.suggestion && (
        <div className="rounded-lg bg-brand/5 px-3 py-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand">
            <Lightbulb className="h-4 w-4" aria-hidden /> {t.suggestion}
          </p>
          <p className="mt-1 whitespace-pre-wrap">{q.suggestion}</p>
        </div>
      )}

      {q.more_context && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-neutral-600 hover:text-brand">{t.moreContext}</summary>
          <p className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-neutral-700 dark:bg-neutral-800/50 dark:text-neutral-200">{q.more_context}</p>
        </details>
      )}

      {/* follow-up question open */}
      {q.status === "rueckfrage" && q.followup_text && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <CircleHelp className="h-4 w-4" aria-hidden /> {t.followupFrom.replace("{name}", personName(q.askee))}
          </p>
          <p className="mt-1 whitespace-pre-wrap">{q.followup_text}</p>
          {iAsked && (
            <form action={answerFollowup} className="mt-2 space-y-2">
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="back" value={back} />
              <textarea name="text" rows={3} required placeholder={t.followupAnswerPh} className="field block w-full" />
              <GermanHint />
              <PendingButton>
                <MessageSquareReply className="h-5 w-5" aria-hidden /> {t.send}
              </PendingButton>
            </form>
          )}
        </div>
      )}

      {/* the answer */}
      {answerLabel && q.status !== "offen" && q.status !== "rueckfrage" && (
        <div className="rounded-lg bg-green-50 px-3 py-2 text-green-950 dark:bg-green-950/30 dark:text-green-100">
          <p className="text-sm font-semibold">
            {t.answer}: {answerLabel}
            {q.answered_at && <span className="ml-2 font-normal text-green-800 dark:text-green-300">{t.answeredAt.replace("{date}", fmt(q.answered_at))}</span>}
          </p>
          {q.answer_text && q.answer_kind !== "auswahl" && <p className="mt-1 whitespace-pre-wrap">{q.answer_text}</p>}
        </div>
      )}

      {iAmAsked && q.status === "offen" && !isInfo && <AnswerBox id={q.id} back={back} choices={q.choices} t={boxT} />}

      {/* info (recipient) and answer (asker): "Gesehen" closes it; "Rückfrage" closes it and opens a new question (A6) */}
      {((iAmAsked && q.status === "offen" && isInfo) || (iAsked && q.status === "beantwortet" && !isInfo)) && (
        <SeenBox id={q.id} back={back} t={{ seen: t.seen, followup: t.followup, followupPh: isInfo ? t.followupPh : t.followupAfterPh, send: t.send, cancel: t.cancel }} />
      )}

      {/* A10: "Ja" became "Nein" after booking – IT & KI cancels or returns it and reports how it went */}
      {iAsked && q.status === "rueckgaengig" && purchase && (
        <div className="space-y-2 rounded-lg bg-amber-50 px-3 py-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Undo2 className="h-4 w-4" aria-hidden /> {t.undo.title.replace("{what}", purchase.what)}
          </p>
          <p className="text-sm">{purchase.recurring ? t.undo.hintRecurring : t.undo.hintOnce}</p>
          <div className="flex flex-wrap gap-2">
            {((purchase.recurring ? ["gekuendigt"] : ["zurueckgegeben", "bleibt"]) as ("gekuendigt" | "zurueckgegeben" | "bleibt")[]).map((r, i) => (
              <form action={undoPurchase} key={r}>
                <input type="hidden" name="id" value={purchase.id} />
                <input type="hidden" name="result" value={r} />
                <input type="hidden" name="back" value={back} />
                <PendingButton className={`btn ${i === 0 ? "btn-primary" : "btn-secondary"} min-h-11 px-4 py-2.5 text-base`}>
                  {i === 0 && <RotateCcw className="h-5 w-5" aria-hidden />} {t.undo[r]}
                </PendingButton>
              </form>
            ))}
          </div>
        </div>
      )}

      {iAmAsked && !isInfo && (q.status === "beantwortet" || q.status === "erledigt" || q.status === "rueckgaengig") && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-neutral-600 hover:text-brand">{t.changeAnswer}</summary>
          <div className="mt-2">
            <AnswerBox id={q.id} back={back} choices={q.choices} withFollowup={false} t={boxT} />
          </div>
        </details>
      )}
    </article>
  );
}
