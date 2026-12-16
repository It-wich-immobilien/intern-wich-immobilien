// "So prüfst du" (WICH-28): the review checklist on the ticket page.
//   reviewer (ticket "Zur Prüfung")  → tick each point "Passt" / "Passt nicht"; a help, "Abnehmen" is not locked
//   person doing the work            → write / change it (by hand or with Olivia), see the ticks
//   everybody else who sees the ticket → read only
import { Check, ClipboardCheck, RotateCcw, X } from "lucide-react";
import type { Messages } from "@/i18n/config";
import { setCheck } from "@/lib/tickets/checks";
import { ChecklistEditor } from "./ChecklistEditor";
import { checksText } from "@/lib/tickets/checkText";
import { TextActions } from "@/components/ui/TextActions";

export type CheckRow = { id: string; pos: number; tun: string; wo: string; erscheint: string; result: "ok" | "nicht_ok" | null };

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
  ticketId, ticketKey, checks, reviewing, canEdit, confidential, status, locale, textLabels, t,
}: {
  ticketId: string; ticketKey: string; checks: CheckRow[]; reviewing: boolean; canEdit: boolean; confidential: boolean; status: string;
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
                  <span className="font-medium">{c.tun}</span>
                </p>
                {c.result && !reviewing && (
                  <span className={`text-xs font-semibold ${c.result === "ok" ? "text-green-700" : "text-red-700"}`}>{c.result === "ok" ? t.ok : t.notOk}</span>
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
                      <dd>{c.erscheint}</dd>
                    </>
                  )}
                </dl>
              )}
              {reviewing && (
                <div className="mt-2 flex flex-wrap gap-2 pl-5">
                  {(["ok", "nicht_ok"] as const).map((r) => (
                    <form key={r} action={setCheck}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="key" value={ticketKey} />
                      <input type="hidden" name="result" value={c.result === r ? "" : r} />
                      <button
                        type="submit"
                        aria-pressed={c.result === r}
                        className={`btn px-3 py-1 text-xs ${
                          c.result === r ? (r === "ok" ? "bg-green-700 text-white" : "bg-red-700 text-white") : "btn-secondary"
                        }`}
                      >
                        {c.result === r ? <RotateCcw className="h-3.5 w-3.5" aria-hidden /> : r === "ok" ? <Check className="h-3.5 w-3.5" aria-hidden /> : <X className="h-3.5 w-3.5" aria-hidden />}
                        {c.result === r ? `${r === "ok" ? t.ok : t.notOk} · ${t.undo}` : r === "ok" ? t.ok : t.notOk}
                      </button>
                    </form>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {checks.length > 0 && locale === "en" && (
        <TextActions text={checksText(checks, t.where, t.appears)} target="en" labels={textLabels} />
      )}
      {((canEdit && status !== "erledigt") || (reviewing && checks.length === 0 && !confidential)) && (
        <ChecklistEditor
          ticketId={ticketId}
          ticketKey={ticketKey}
          initial={checks.map((c) => ({ tun: c.tun, wo: c.wo, erscheint: c.erscheint }))}
          confidential={confidential}
          oliviaOnly={!canEdit}
          locale={locale}
          textLabels={textLabels}
          t={t}
        />
      )}
    </section>
  );
}
