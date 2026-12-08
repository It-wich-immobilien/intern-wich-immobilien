// WICH-7.3 Der Weg einer Aufgabe – Kasten oben auf der Ticket-Seite einer Marketing-Aufgabe:
// der Weg mit Namen, wer gerade dran ist, Rückfragen, alle Fassungen mit Paulas Urteil, Freigeben / Ändern lassen,
// Umsetzen. Bis WICH-7.4 können Admins die Meldungen der KI von Hand auslösen („Test: KI-Meldung“).
import Link from "next/link";
import { Bot, Check, CircleHelp, FlaskConical, Pencil, Send, ShieldCheck, ShieldAlert, UserRound } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/shell/viewer";
import { getPeople } from "@/lib/tickets/people";
import { agentLabel } from "@/lib/ai/agents";
import { agentName, ROUTE_STEPS, routeTask, type RouteStep } from "@/lib/ki-team/route";
import { TASKS_EN } from "@/lib/ki-team/marketing.en";
import { RouteAutoRefresh } from "@/components/ki-team/RouteAutoRefresh";
import { routeAnswer, routeApprove, routeChange, routeDone, routeSetApprover, routeSubmit, routeTestReport } from "@/lib/ki-team/routeActions";

import { GermanHint } from "@/components/ui/GermanHint";
import { FormattedText } from "@/components/ui/FormattedText";
import { EntscheidungKarte } from "@/components/ki-team/EntscheidungKarte";
type Person = { id: string; full_name: string | null; email: string } | null;
type RouteRow = {
  id: string;
  key: string;
  team_task: number;
  route_step: RouteStep;
  route_writer: string | null;
  route_checker: string | null;
  route_details: Record<string, unknown>;
  route_waiting: "angabe" | "wissen" | "zuordnung" | null;
  route_question: string | null;
  route_returns: number;
  route_first_pass: boolean | null;
  assignee: Person;
  approver: Person;
  reporter: Person;
};
type Version = {
  id: string;
  nr: number;
  body: string;
  author_agent: string | null;
  author: Person;
  request: string | null;
  check_result: "frei" | "nicht_frei" | null;
  check_note: string | null;
  body_en?: string | null;
  check_note_en?: string | null;
  created_at: string;
};

const nameOf = (p: Person) => (p ? p.full_name || p.email : "–");
const one = <T,>(x: T | T[]): T => (Array.isArray(x) ? x[0] : x);

export async function RouteBox({ ticketId, viewer }: { ticketId: string; viewer: Viewer }) {
  const { t, locale } = await getMessages();
  const tr = t.route;
  const supabase = await createClient();
  const [{ data: row }, { data: vs }] = await Promise.all([
    supabase
      .from("it_tickets")
      .select(
        "id, key, team_task, route_step, route_writer, route_checker, route_details, route_waiting, route_question, route_returns, route_first_pass, " +
          "assignee:profiles!it_tickets_assignee_fkey(id, full_name, email), approver:profiles!it_tickets_route_approver_fkey(id, full_name, email), reporter:profiles!it_tickets_reporter_fkey(id, full_name, email)",
      )
      .eq("id", ticketId)
      .maybeSingle(),
    supabase
      .from("it_ticket_versions")
      .select("id, nr, body, body_en, author_agent, request, check_result, check_note, check_note_en, created_at, author:profiles!it_ticket_versions_author_user_fkey(id, full_name, email)")
      .eq("ticket_id", ticketId)
      .order("nr", { ascending: false }),
  ]);
  if (!row) return null;
  const r = row as unknown as RouteRow;
  r.assignee = one(r.assignee);
  r.approver = one(r.approver);
  r.reporter = one(r.reporter);
  const versions = ((vs ?? []) as unknown as Version[]).map((v) => ({ ...v, author: one(v.author) }));
  const task = routeTask(r.team_task);
  const taskName = locale === "en" ? TASKS_EN[r.team_task]?.[0] ?? task?.name : task?.name;

  const me = viewer.id;
  const canApprove = r.approver?.id === me || viewer.isAdmin;
  const canAct = [r.assignee?.id, r.approver?.id, r.reporter?.id].includes(me) || viewer.isAdmin;
  const ai = (id: string | null) => (id ? agentLabel({ name: agentName(id) ?? id }) : null);
  const writer = ai(r.route_writer);
  const checker = ai(r.route_checker);

  // Wer bei welchem Schritt dran ist
  const holder: Record<RouteStep, string> = {
    ki: writer ?? nameOf(r.assignee),
    pruefung: checker ?? "–",
    freigabe: nameOf(r.approver),
    umsetzen: nameOf(r.assignee),
    erledigt: "",
  };
  const steps = ROUTE_STEPS.filter((s) => s !== "ki" || r.route_writer || versions.length > 1 || r.route_step === "ki");
  const current = steps.indexOf(r.route_step);
  const prepared = [writer, checker].filter(Boolean).join(` ${tr.and} `);
  const people = canAct ? await getPeople(viewer) : [];
  // internal keys (ids, the figures text written for the AI) are not shown; the decision card shows the figures
  const HIDDEN = new Set(["vorschlag", "zahlen", "werte", "auftrag"]);
  const details = Object.entries(r.route_details ?? {}).filter(
    ([k, v]) => typeof v === "string" && !k.startsWith("pending_") && !(r.team_task === 14 && HIDDEN.has(k)) && k !== "vorschlag",
  ) as [string, string][];
  const label = (k: string) => (tr.detailLabels as Record<string, string>)[k] ?? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " ");
  const isEn = locale === "en";
  const bodyOf = (v: Version) => (isEn && v.body_en) || v.body;
  const noteOf = (v: Version) => (isEn && v.check_note_en) || v.check_note;
  const answers = (Array.isArray(r.route_details?.answers) ? r.route_details.answers : []) as { question: string | null; answer: string }[];
  const { data: liveRows } = await supabase.rpc("ki_fortschritt_get", { p_ticket: r.id, p_limit: 6 });
  const live = (liveRows ?? []) as { agent: string; detail: { text?: string; text_en?: string }; created_at: string }[];
  const time = (s: string) => new Date(s).toLocaleTimeString(locale === "de" ? "de-DE" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const fmt = (s: string) =>
    new Date(s).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });
  const hidden = (
    <>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="key" value={r.key} />
    </>
  );

  return (
    <section className="card space-y-4 border-violet-200 p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Bot className="h-5 w-5 text-violet-700" aria-hidden /> {tr.title}
        </h2>
        <Link href="/ki-team/marketing/aufgaben" className="text-xs text-neutral-500 hover:underline">
          {tr.taskNr.replace("{nr}", String(r.team_task))} · {taskName}
        </Link>
      </div>

      {/* Der Weg mit Namen */}
      <p className="text-sm text-neutral-700">
        {prepared && <>{tr.preparedBy.replace("{names}", prepared)} → </>}
        {tr.approves.replace("{name}", nameOf(r.approver))} → {tr.implements.replace("{name}", nameOf(r.assignee))} → {tr.steps.erledigt}
      </p>
      <ol className="grid gap-2 sm:grid-cols-5" aria-label={tr.title}>
        {steps.map((s, i) => {
          const state = i < current || r.route_step === "erledigt" ? "done" : i === current ? "now" : "next";
          return (
            <li
              key={s}
              className={`rounded-lg border px-3 py-2 text-xs ${
                state === "now" ? "border-violet-600 bg-violet-50 font-medium text-violet-900" : state === "done" ? "border-green-200 bg-green-50 text-green-900" : "border-neutral-200 text-neutral-500"
              }`}
            >
              <span className="flex items-center gap-1">
                {state === "done" && <Check className="h-3.5 w-3.5" aria-hidden />}
                {tr.steps[s]}
              </span>
              {holder[s] && <span className="block truncate text-[11px] opacity-80">{holder[s]}</span>}
            </li>
          );
        })}
      </ol>

      {/* Ein KI-Assistent ist dran: Seite aktualisiert sich selbst (WICH-7.4) */}
      {(r.route_step === "ki" || r.route_step === "pruefung") && !r.route_waiting && (r.route_step === "pruefung" || r.route_writer) && (
        <>
          <RouteAutoRefresh label={tr.working.replace("{name}", (r.route_step === "ki" ? writer : checker) ?? "")} />
          {/* what the assistant is doing right now (0066), newest first */}
          {live.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-violet-50/60 p-3 text-sm dark:bg-violet-950/30">
              {live.map((l, i) => (
                <li key={i} className={`flex gap-2 ${i === 0 ? "font-medium text-violet-900 dark:text-violet-200" : "text-neutral-600"}`}>
                  <span className="shrink-0 tabular-nums text-xs text-neutral-500">{time(l.created_at)}</span>
                  <span>{(locale === "en" && l.detail?.text_en) || l.detail?.text}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {/* Wartet auf einen Menschen */}
      {r.route_waiting && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium text-amber-900">
            <CircleHelp className="h-4 w-4" aria-hidden /> {tr.waiting[r.route_waiting]}
          </p>
          {r.route_question && <p className="whitespace-pre-wrap text-amber-950">{r.route_question}</p>}
          {canAct && !r.route_writer && r.route_step === "ki" ? (
            <form action={routeSubmit} className="space-y-2">
              {hidden}
              <textarea name="text" rows={6} required defaultValue={versions[0]?.body ?? ""} className="field block w-full" />
              <GermanHint />
              <button type="submit" className="btn btn-primary">
                <Send className="h-4 w-4" aria-hidden /> {tr.submitVersion}
              </button>
            </form>
          ) : canAct ? (
            <form action={routeAnswer} className="space-y-2">
              {hidden}
              {/* text field full width, the German hint UNDER it, then the button (Caleb 07.12.2026) */}
              <textarea name="answer" rows={2} required={r.route_waiting === "angabe"} placeholder={r.route_waiting === "wissen" ? tr.knowledgeHint : tr.answerPh} className="field block w-full" />
              <GermanHint />
              <button type="submit" className="btn btn-primary">
                <Send className="h-4 w-4" aria-hidden /> {r.route_waiting === "wissen" ? tr.continue : tr.answer}
              </button>
            </form>
          ) : (
            <p className="text-xs text-amber-900">{tr.waitingFor.replace("{name}", nameOf(r.assignee))}</p>
          )}
        </div>
      )}

      {/* Freigabe */}
      {r.route_step === "freigabe" && !r.route_waiting && (
        <div className="space-y-3 rounded-lg border-2 border-brand p-3 text-sm">
          <p className="font-medium">{canApprove ? tr.yourApproval : tr.approvalBy.replace("{name}", nameOf(r.approver))}</p>
          {versions[0]?.check_result === "nicht_frei" && <p className="text-xs text-amber-800">{tr.decideDespite}</p>}
          {canApprove && (
            <div className="flex flex-wrap items-start gap-3">
              <form action={routeApprove}>
                {hidden}
                <button type="submit" className="btn btn-primary">
                  <Check className="h-4 w-4" aria-hidden /> {tr.approve}
                </button>
              </form>
              <details className="min-w-0 flex-1">
                <summary className="btn btn-secondary inline-flex cursor-pointer">
                  <Pencil className="h-4 w-4" aria-hidden /> {tr.change}
                </summary>
                <div className="mt-2 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {tr.quick.map((q: string) => (
                      <form key={q} action={routeChange}>
                        {hidden}
                        <input type="hidden" name="quick" value={q} />
                        <button type="submit" className="rounded-full border border-neutral-300 px-3 py-1 text-xs hover:border-brand">
                          {q}
                        </button>
                      </form>
                    ))}
                  </div>
                  <form action={routeChange} className="space-y-2">
                    {hidden}
                    <textarea name="request" rows={2} required placeholder={tr.changePh} className="field block w-full" />
                    <GermanHint />
                    <button type="submit" className="btn btn-secondary">
                      <Send className="h-4 w-4" aria-hidden /> {tr.sendBack}
                    </button>
                  </form>
                </div>
              </details>
            </div>
          )}
        </div>
      )}

      {/* Umsetzen */}
      {r.route_step === "umsetzen" && (
        <div className="space-y-2 rounded-lg border border-green-300 bg-green-50 p-3 text-sm">
          <p className="font-medium text-green-900">{tr.implementNow.replace("{name}", nameOf(r.assignee))}</p>
          <p className="text-xs text-green-900">{tr.noAgentSends}</p>
          {canAct && (
            <form action={routeDone}>
              {hidden}
              <button type="submit" className="btn btn-primary">
                <Check className="h-4 w-4" aria-hidden /> {tr.done}
              </button>
            </form>
          )}
        </div>
      )}
      {r.route_step === "erledigt" && r.route_first_pass !== null && (
        <p className="text-xs text-neutral-500">{r.route_first_pass ? tr.firstPassYes : tr.firstPassNo}</p>
      )}

      {/* Angaben */}
      {(details.length > 0 || answers.length > 0) && (
        <div>
          <p className="label-sm mb-1">{tr.details}</p>
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
            {details.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-neutral-500">{label(k)}</dt>
                <dd><FormattedText text={(tr.detailValues as Record<string, string>)[v] ?? v} /></dd>
              </div>
            ))}
            {answers.map((a, i) => (
              <div key={i} className="contents">
                <dt className="text-neutral-500">{a.question || tr.answerLabel}</dt>
                <dd className="whitespace-pre-wrap">{a.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Fassungen */}
      {/* Anton's ad review (task 9): the versions are shown below as cards per ad (AntonPunkte), newest open */}
      {versions.length > 0 && r.team_task === 9 && (
        <p className="text-sm text-neutral-600">{tr.antonVersionsBelow.replace("{n}", String(versions.length))}</p>
      )}
      {/* Anton's campaign decision (task 14): the newest as a card, like on the marketing page */}
      {versions.length > 0 && r.team_task === 14 && <EntscheidungKarte ticketId={r.id} />}
      {versions.length > 0 && r.team_task !== 9 && (
        <details className="group space-y-3" open={r.team_task !== 14}>
          <summary className="label-sm cursor-pointer list-none">
            {r.team_task === 14 ? tr.versionsAsText.replace("{n}", String(versions.length)) : tr.versions.replace("{n}", String(versions.length))}
          </summary>
          {versions.map((v, i) => (
            <article key={v.id} className={`rounded-lg border p-3 text-sm ${i === 0 ? "border-neutral-300" : "border-neutral-200 opacity-80"}`}>
              <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <b className="text-neutral-800">{tr.version.replace("{nr}", String(v.nr))}</b>
                <span className="inline-flex items-center gap-1">
                  {v.author_agent ? <Bot className="h-3.5 w-3.5" aria-hidden /> : <UserRound className="h-3.5 w-3.5" aria-hidden />}
                  {v.author_agent ? ai(v.author_agent) : nameOf(v.author)}
                </span>
                · {fmt(v.created_at)}
              </p>
              {v.request && <p className="mb-2 rounded bg-neutral-50 px-2 py-1 text-xs text-neutral-600">{tr.onRequest.replace("{text}", v.request)}</p>}
              <FormattedText text={bodyOf(v)} />
              {isEn && !v.body_en && <p className="mt-1 text-xs text-neutral-500">{tr.onlyGerman}</p>}
              {v.check_result && (
                <p className={`mt-2 flex items-start gap-1.5 rounded px-2 py-1 text-xs ${v.check_result === "frei" ? "bg-green-50 text-green-900" : "bg-amber-50 text-amber-900"}`}>
                  {v.check_result === "frei" ? <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
                  <span>
                    <b>{checker ?? tr.check}: {v.check_result === "frei" ? tr.free : tr.notFree}</b>
                    {noteOf(v) && <> · {noteOf(v)}</>}
                  </span>
                </p>
              )}
            </article>
          ))}
        </details>
      )}

      {/* Freigabe an jemand anderen (Vertretung) */}
      {canAct && r.route_step !== "erledigt" && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-neutral-500 hover:text-neutral-800">{tr.otherApprover}</summary>
          <form action={routeSetApprover} className="mt-2 flex flex-wrap items-center gap-2">
            {hidden}
            <select name="approver" defaultValue={r.approver?.id ?? ""} className="field py-1.5">
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary py-1.5 text-sm">
              {tr.save}
            </button>
          </form>
        </details>
      )}

      {/* Nur zum Testen bis WICH-7.4 */}
      {viewer.isAdmin && (r.route_step === "ki" || r.route_step === "pruefung") && !r.route_waiting && (r.route_step === "pruefung" || r.route_writer) && (
        <details className="rounded-lg border border-dashed border-neutral-300 p-3 text-sm">
          <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-600">
            <FlaskConical className="h-4 w-4" aria-hidden /> {tr.test.title.replace("{name}", (r.route_step === "ki" ? writer : checker) ?? "")}
          </summary>
          <p className="mt-2 text-xs text-neutral-500">{tr.test.hint}</p>
          <form action={routeTestReport} className="mt-2 space-y-2">
            {hidden}
            <input type="hidden" name="agent" value={(r.route_step === "ki" ? r.route_writer : r.route_checker) ?? ""} />
            <select name="message" className="field w-full py-1.5">
              {(["fertig", "angabe_fehlt", "wissen_fehlt", "nicht_meine"] as const).map((m) => (
                <option key={m} value={m}>
                  {tr.messages[m]}
                </option>
              ))}
            </select>
            {r.route_step === "ki" ? (
              <textarea name="body" rows={4} placeholder={tr.test.bodyPh} className="field block w-full" />
            ) : (
              <select name="result" className="field w-full py-1.5">
                <option value="frei">{tr.free}</option>
                <option value="nicht_frei">{tr.notFree}</option>
              </select>
            )}
            <input name="note" placeholder={tr.test.notePh} className="field block w-full" />
            <button type="submit" className="btn btn-secondary py-1.5 text-sm">
              {tr.test.send}
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
