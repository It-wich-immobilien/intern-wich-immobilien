// "So prüfst du" (WICH-28): the review checklist on the ticket page.
//   reviewer (ticket "Zur Prüfung")  → mark each point "Passt" / "Passt nicht" (with comment); "Abnehmen" only when all "Passt" (0110)
//   person doing the work or reviewer → write / change it (by hand or with Olivia); locked from "Erledigt" until back in review (0111)
//   everybody else who sees the ticket → read only
import { Check, ClipboardCheck, X } from "lucide-react";
import { AutoTranslate } from "./AutoTranslate";
import type { Messages } from "@/i18n/config";
import { CheckMark } from "./CheckMark";
import { ChecklistEditor } from "./ChecklistEditor";
import { checksText } from "@/lib/tickets/checkText";
import { TextActions } from "@/components/ui/TextActions";

export type CheckRow = { id: string; pos: number; tun: string; wo: string; erscheint: string; result: "ok" | "nicht_ok" | null; note: string | null };

// "Bei mir – /bei-mir" → link to /bei-mir, text stays
function Where({ wo }: { wo: string }) {
  const m = wo.match(/(\/[A-Za-z0-9\-_/?=&#.%]*)/);
  if (!m) return <>{wo}</>;
  const [before, after] = [wo.slice(0, m.index), wo.slice((m.index ?? 0) + m[1].length)];
  return (
    <>
      {before}
      <a href={m[1]} target="_blank" rel="noreferrer" className="text-brand hover:underline">
        {m[1]}
      </a>
      {after}
    </>
  );
}

export function Checklist({
  ticketId, ticketKey, checks, reviewing, canEdit, locked = false, confidential, status, locale, textLabels, t,
}: {
  ticketId: string; ticketKey: string; checks: CheckRow[]; reviewing: boolean; canEdit: boolean; locked?: boolean; confidential: boolean; status: string;
  locale: string; textLabels: Messages["textActions"]; t: Messages["tickets"]["checks"];
}) {
  if (!reviewing && !canEdit && checks.length === 0) return null;
  const done = checks.filter((c) => c.result).length;
  return (
    <section id="pruefliste" className="card scroll-mt-24 space-y-3 p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <ClipboardCheck className="h-5 w-5 text-brand" aria-hidden /> {reviewing ? t.title : t.titleAll}
        </h2>
        {checks.length > 0 && <span className="text-sm text-neutral-600">{t.progress.replace("{n}", String(done)).replace("{m}", String(checks.length))}</span>}
      </div>
      {reviewing && checks.length > 0 && <p className="text-sm text-neutral-600">{t.intro}</p>}
      {reviewing && checks.length === 0 && <p className="text-sm text-neutral-600">{t.noneReviewer}</p>}
      {canEdit && status === "pruefung" && checks.length === 0 && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">{t.missingOnReview}</p>}
      {checks.length > 0 && (
        <AutoTranslate
          key={`${locale}|${checks.map((c) => `${c.id}:${c.result ?? ""}:${c.note ?? ""}`).join("|")}`}
          active={locale === "en"}
          busyLabel={t.translating}
          fallback={<TextActions text={checksText(checks, t.where, t.appears)} target="en" labels={textLabels} />}
        >
        <ol className="space-y-2">
          {checks.map((c) => (
            <li
              key={c.id}
              className={`rounded-lg border p-3 text-sm ${
                c.result === "ok" ? "border-green-200 bg-green-50/50" : c.result === "nicht_ok" ? "border-red-200 bg-red-50/50" : "border-neutral-200 dark:border-neutral-700"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 flex-1">
                  <span className="mr-1 font-mono text-xs text-neutral-500">{c.pos}.</span>
                  <span className="font-medium" data-tr>{c.tun}</span>
                </p>
                {c.result && !reviewing && (
                  <span title={c.result === "ok" ? t.ok : t.notOk} aria-label={c.result === "ok" ? t.ok : t.notOk}
                    className={`grid h-6 w-9 place-items-center rounded-md text-white ${c.result === "ok" ? "bg-green-700" : "bg-red-700"}`}>
                    {c.result === "ok" ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                  </span>
                )}
              </div>
              {(c.wo || c.erscheint) && (
                <dl className="mt-1 grid gap-0.5 pl-5 text-xs text-neutral-700 sm:grid-cols-[6.5rem_1fr]">
                  {c.wo && (
                    <>
                      <dt className="text-neutral-500">{t.where}</dt>
                      <dd>
                        <Where wo={c.wo} />
                      </dd>
                    </>
                  )}
                  {c.erscheint && (
                    <>
                      <dt className="text-neutral-500">{t.appears}</dt>
                      <dd data-tr>{c.erscheint}</dd>
                    </>
                  )}
                </dl>
              )}
              {c.note && (
                <p className={`mt-1 pl-5 text-xs ${c.result === "nicht_ok" ? "text-red-800" : "text-neutral-700"}`}>
                  <span className="font-medium">{t.note}:</span> <span data-tr>{c.note}</span>
                </p>
              )}
              {reviewing && (
                <CheckMark id={c.id} ticketKey={ticketKey} result={c.result} note={c.note} t={t} />
              )}
            </li>
          ))}
        </ol>
        </AutoTranslate>
      )}
      {locked && checks.length > 0 && <p className="text-xs text-neutral-500">{t.lockedHint}</p>}
      {canEdit && (
        <ChecklistEditor
          ticketId={ticketId}
          ticketKey={ticketKey}
          initial={checks.map((c) => ({ tun: c.tun, wo: c.wo, erscheint: c.erscheint }))}
          confidential={confidential}
          locale={locale}
          textLabels={textLabels}
          t={t}
        />
      )}
    </section>
  );
}
