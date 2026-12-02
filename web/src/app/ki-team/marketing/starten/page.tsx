// /ki-team/marketing/starten?nr=1 – eine Marketing-Aufgabe starten (WICH-7.3, „So starten“).
// Fragt nur, was die Aufgabe braucht (lib/ki-team/route.ts), dazu: wer verantwortlich ist (Rückfragen, Umsetzen) und
// wer freigibt. Erst mit „So starten“ entsteht das Ticket (AUF-x) auf dem Weg. Kein KI-Assistent sendet oder
// veröffentlicht etwas. Später zusätzlich aus dem KI-Chat (WICH-7.7).
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Bot, Play } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { getPeople } from "@/lib/tickets/people";
import { agentLabel } from "@/lib/ai/agents";
import { Alert } from "@/components/ui/Alert";
import { DEFAULT_APPROVER_NAME, ROUTES, agentName, routeTask } from "@/lib/ki-team/route";
import { TASKS_EN } from "@/lib/ki-team/marketing.en";
import { startTeamTask } from "@/lib/ki-team/routeActions";

import { GermanHint } from "@/components/ui/GermanHint";
export default async function StartTaskPage({ searchParams }: { searchParams: Promise<{ nr?: string; fehler?: string }> }) {
  const { t, locale } = await getMessages();
  const tr = t.route;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { nr: rawNr, fehler } = await searchParams;
  const nr = Number(rawNr);
  const route = ROUTES[nr];
  const task = routeTask(nr);
  if (!route || !task) notFound();
  const en = locale === "en";
  const [name, text] = en && TASKS_EN[nr] ? TASKS_EN[nr] : [task.name, task.text];
  const people = await getPeople(viewer);
  const approver = people.find((p) => p.name.startsWith(DEFAULT_APPROVER_NAME))?.id ?? "";
  const ai = (id: string | null) => (id ? agentLabel({ name: agentName(id) ?? id }) : null);
  const way = [
    ai(route.writer) ? tr.wayWriter.replace("{name}", ai(route.writer)!) : tr.wayYouWrite,
    route.checker ? tr.wayChecker.replace("{name}", ai(route.checker)!) : null,
    tr.wayApprove,
    tr.wayImplement,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href={task.assistant ? `/ki-team/marketing/${task.assistant}` : "/ki-team#marketing"} className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {tr.back}
      </Link>
      <header>
        <p className="text-sm font-medium text-neutral-500">{tr.taskNr.replace("{nr}", String(nr))}</p>
        <h1 className="text-2xl font-bold">{name}</h1>
        <p className="mt-1 text-sm text-neutral-600">{text}</p>
      </header>
      {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}

      <ol className="card flex flex-wrap items-center gap-2 p-3 text-xs text-neutral-700">
        <Bot className="h-4 w-4 text-violet-700" aria-hidden />
        {way.map((w, i) => (
          <li key={i}>
            {i > 0 && <span className="mr-2 text-neutral-400">→</span>}
            {w}
          </li>
        ))}
      </ol>

      <form action={startTeamTask} className="card space-y-4 p-4 md:p-5">
        <input type="hidden" name="nr" value={nr} />
        {route.fields.map((f) => (
          <label key={f.id} className="block space-y-1 text-sm">
            <span className="font-medium">
              {en ? f.labelEn : f.label}
              {!f.required && <span className="ml-1 text-xs font-normal text-neutral-500">({tr.optional})</span>}
            </span>
            {f.long ? (
              <textarea name={`f_${f.id}`} rows={3} required={f.required} placeholder={en ? f.hintEn : f.hint} className="field block w-full" />
            ) : (
              <input name={`f_${f.id}`} required={f.required} placeholder={en ? f.hintEn : f.hint} className="field block w-full" />
            )}
            <GermanHint />
          </label>
        ))}
        {!route.writer && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{tr.yourText}</span>
            <textarea name="text" rows={8} required className="field block w-full" />
            <GermanHint />
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{tr.responsible}</span>
            <select name="assignee" defaultValue={viewer.id} className="field block w-full">
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="block text-xs text-neutral-500">{tr.responsibleHint}</span>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{tr.approver}</span>
            <select name="approver" defaultValue={approver} required className="field block w-full">
              {!approver && <option value="">–</option>}
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="block text-xs text-neutral-500">{tr.approverHint}</span>
          </label>
        </div>
        <p className="text-xs text-neutral-500">{tr.noAgentSends}</p>
        <button type="submit" className="btn btn-primary">
          <Play className="h-4 w-4" aria-hidden /> {tr.startButton}
        </button>
      </form>
    </div>
  );
}
