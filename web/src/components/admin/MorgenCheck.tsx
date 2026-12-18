// Morning check (Caleb 09.12.2026, migration 0085): one line per automatic job – green tick, yellow or red mark,
// when it last worked, and (if not green) what to do and which log to open. Used on /admin/morgen-check (full)
// and on the dashboard (compact: only what is not green, or one "all fine" line).
import Link from "next/link";
import { CircleAlert, CircleCheck, CircleX, Sunrise } from "lucide-react";
import type { Locale, Messages } from "@/i18n/config";
import { logOrdner, type Check } from "@/lib/admin/morgenCheck";

const ICON = { ok: CircleCheck, warn: CircleAlert, fail: CircleX };
const TONE = { ok: "text-green-600", warn: "text-amber-600", fail: "text-red-600" };

export function MorgenCheckListe({ checks, t, locale, kompakt = false }: { checks: Check[]; t: Messages; locale: Locale; kompakt?: boolean }) {
  const tm = t.morgenCheck;
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const when = (d: string | null) => (d ? new Date(d).toLocaleString(loc, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" }) : tm.never);
  const day = (d: unknown) => (d ? new Date(String(d)).toLocaleDateString(loc, { dateStyle: "medium", timeZone: "Europe/Berlin" }) : "–");
  const ordner = logOrdner();
  const satz = (c: Check) => {
    const j = tm.jobs[c.key];
    const raw = c.status === "ok" ? j.ok : c.status === "warn" ? j.warn : j.fail;
    const d = (c.detail ?? {}) as Record<string, unknown>;
    return raw
      .replace("{d}", day(c.key === "anton" ? c.zuletzt : c.detail))
      .replace("{n}", String(c.key === "ki" ? d.haengt ?? 0 : c.detail ?? 0))
      .replace("{e}", String(c.key === "ki" ? d.fehler ?? 0 : c.detail ?? 0));
  };
  const probleme = checks.filter((c) => c.status !== "ok");
  const liste = kompakt ? probleme : checks;

  if (kompakt) {
    return (
      <section className={`card space-y-2 p-4 ${probleme.length ? "border-l-4 border-l-red-500" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <Sunrise className="h-5 w-5 text-brand" aria-hidden /> {tm.title}
          </h2>
          <Link href="/admin/morgen-check" className="text-sm text-brand hover:underline">{tm.open} →</Link>
        </div>
        {probleme.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
            <CircleCheck className="h-4 w-4 text-green-600" aria-hidden /> {tm.allOk.replace("{n}", String(checks.length))}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {liste.map((c) => {
              const Icon = ICON[c.status];
              return (
                <li key={c.key} className="flex items-start gap-2 text-sm">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${TONE[c.status]}`} aria-label={tm.status[c.status]} />
                  <span>
                    <b>{tm.jobs[c.key].name}:</b> {satz(c)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <ul className="card divide-y divide-neutral-100 p-0 dark:divide-neutral-800">
      {liste.map((c) => {
        const Icon = ICON[c.status];
        const j = tm.jobs[c.key];
        return (
          <li key={c.key} className="flex items-start gap-3 p-4">
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${TONE[c.status]}`} aria-label={tm.status[c.status]} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <b>{j.name}</b>
                <small className="text-neutral-500">{tm.last.replace("{when}", when(c.zuletzt))}</small>
              </p>
              <p className="text-xs text-neutral-500">{j.when}</p>
              <p className="text-sm">{satz(c)}</p>
              {c.status !== "ok" && (
                <div className="space-y-1 rounded-md bg-neutral-50 p-2 text-sm dark:bg-neutral-900">
                  <p>
                    <b>{tm.todo}</b> {j.todo}
                  </p>
                  <p className="text-xs text-neutral-600">{tm.logOn}</p>
                  <code className="block overflow-x-auto whitespace-nowrap rounded bg-neutral-900 px-2 py-1 text-xs text-neutral-100">
                    tail -n 30 {ordner}/{j.log}
                  </code>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
