// /ki-team/marketing/<id> – Karte eines KI-Assistenten im Marketing (WICH-7.2), aus den Daten in lib/ki-team/marketing.ts:
// Vorderseite (zwei Sätze, kann / macht nicht), Rückseite (Auftrag, Grenzen, Zugänge, Kennzahl, Grenz-Tests), Aufgaben.
// Für alle sichtbar. Inhalte von Niclas (Deutsch; Englisch als Übersetzung in lib/ki-team/marketing.en.ts). Noch kein Gespräch und kein Protokoll – der Assistent ist nicht gestartet.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Clock, ListChecks, ScrollText, ShieldCheck, X } from "lucide-react";
import { AgentLog, type LogRow } from "@/components/agents/AgentLog";
import { createClient } from "@/lib/supabase/server";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { agentLabel } from "@/lib/ai/agents";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { TeamTaskTable } from "@/components/agents/TeamTaskTable";
import { routeStats } from "@/lib/ki-team/routeStats";
import { MARKETING_SOURCE } from "@/lib/ki-team/marketing";
import { localAssistant, localTasks, pausedNote, readyLater } from "@/lib/ki-team/local";

export default async function TeamAssistantPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = await getMessages();
  const ta = t.agents;
  const tm = ta.team;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { id } = await params;
  const a = localAssistant(id, locale);
  if (!a) notFound();
  const label = agentLabel(a);
  const fill = (s: string) => s.replaceAll("{name}", label);
  const tasks = localTasks(locale).filter((x) => a.tasks.includes(x.nr));
  const ready = tasks.filter((x) => x.approved);
  const later = tasks.filter((x) => !x.approved);
  const back: [string, string][] = [
    [tm.mission, a.mission],
    [tm.notMission, a.notMission],
    [tm.limits, a.limits],
    [tm.access, a.access],
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link href="/ki-team" className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {tm.back}
      </Link>

      {a.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- static picture from /public (AUF-5, Niclas's portraits)
        <img src={a.photo} alt={ta.photoAlt.replace("{name}", label)} className="h-56 w-full rounded-xl object-cover object-[50%_30%] sm:h-80" />
      )}
      <div className="card flex flex-col gap-5 p-5 sm:flex-row">
        <AgentAvatar agent={a} size="lg" label={ta.badge} />
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="text-2xl font-bold">
            {label}
            <span className="ml-2 align-middle rounded-md bg-neutral-100 px-2 py-0.5 text-sm font-medium text-neutral-700">{a.role}</span>
          </h1>
          <p className="text-sm text-neutral-700">{a.about}</p>
          <p className="text-xs text-neutral-500">
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">{a.status}</span> ·{" "}
            {readyLater(a.tasks, tm.tasksCount, tm.tasksPaused)}
            {!a.avatar && <> · {ta.noPortrait}</>}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-4 md:p-5">
          <h2 className="label-sm">{fill(ta.skills)}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {a.can.map((x) => (
              <li key={x} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-700" aria-hidden /> {x}
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-4 md:p-5">
          <h2 className="label-sm">{fill(ta.limits)}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {a.cannot.map((x) => (
              <li key={x} className="flex gap-2">
                <X className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden /> {x}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-4 md:p-5">
        <h2 className="label-sm">{tm.backSide}</h2>
        <dl className="mt-3 grid gap-3 text-sm md:grid-cols-2">
          {back.map(([k, v]) => (
            <div key={k} className="rounded-lg bg-neutral-50 p-3">
              <dt className="text-xs font-medium text-neutral-500">{k}</dt>
              <dd className="mt-1">{v}</dd>
            </div>
          ))}
          <div className="rounded-lg bg-neutral-50 p-3">
            <dt className="text-xs font-medium text-neutral-500">{tm.measure}</dt>
            <dd className="mt-1">
              <ul className="list-disc space-y-1 pl-4">
                {a.measure.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </dd>
          </div>
          <div className="rounded-lg bg-neutral-50 p-3">
            <dt className="text-xs font-medium text-neutral-500">{tm.edgeTests}</dt>
            <dd className="mt-1">
              <ul className="list-disc space-y-1 pl-4">
                {a.edgeTests.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <ListChecks className="h-5 w-5 text-brand" aria-hidden /> {tm.tasks}
          </h2>
          <Link href="/ki-team/marketing/aufgaben" className="text-sm text-brand hover:underline">
            {tm.allTasks}
          </Link>
        </div>
        {ready.length > 0 && <TeamTaskTable tasks={ready} t={tm.catalog} locale={locale} showAssistant={false} route={t.route} stats={await routeStats()} />}
        {later.length > 0 && (
          <details className="card group p-4 text-sm">
            <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-neutral-700">
              <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden />
              <Clock className="h-4 w-4 text-neutral-500" aria-hidden /> {tm.later.replace("{n}", String(later.length))}
            </summary>
            <p className="mt-2 text-xs text-neutral-500">{tm.laterHint}</p>
            <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {later.map((x) => (
                <li key={x.nr} className="flex gap-2">
                  <span className="w-8 shrink-0 tabular-nums text-neutral-400">{x.nr}</span>
                  <span>
                    {x.name}
                    {pausedNote(x.knowledgeState, locale) && (
                      <span className="block text-xs text-amber-800">{pausedNote(x.knowledgeState, locale)}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* Protokoll: was dieser Assistent getan hat (nur Admins) */}
      {viewer.isAdmin && viewer.viewAdmin && (
        <section className="card p-4 md:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <ScrollText className="h-4 w-4 text-brand" aria-hidden /> {t.agentLog.ofAssistant.replace("{name}", agentLabel(a))}
            </h2>
            <Link href={`/ki-team/protokoll?ki=${a.id}`} className="text-sm text-brand hover:underline">
              {t.agentLog.allLink}
            </Link>
          </div>
          <AgentLog rows={await assistantLog(a.id)} t={t} locale={locale} showAgent={false} />
        </section>
      )}

      <section className="card p-4 text-sm md:p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-4 w-4 text-brand" aria-hidden /> {tm.common}
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-700">
          {tm.commonItems.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-neutral-500">{tm.source.replace("{cards}", MARKETING_SOURCE.cards).replace("{tasks}", MARKETING_SOURCE.tasks)}</p>
      </section>
    </div>
  );
}

// Letzte 50 Taten dieses Assistenten (ai_agent_actions_list, 0039 – prüft Admin mit Authenticator)
async function assistantLog(agent: string): Promise<LogRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ai_agent_actions_list", { p_agent: agent, p_limit: 50 });
  if (error) console.error("[ki-protokoll]", error.message);
  return (data ?? []) as LogRow[];
}
