// /ki-team – alle KI-Agenten wie eine Team-Liste: Porträt mit „KI“-Kennzeichen, Name, Aufgabe (WICH-6.7).
// Für alle sichtbar. Admins sehen oben das Daily Stand-up (9:00 automatisch, sonst „Status abrufen“);
// das Protokoll und das Gespräch mit dem Agenten stehen auf der Seite des Agenten – nur für Admins.
// Darunter das KI-Team Marketing (WICH-7.2): die sieben Karten von Niclas, noch nicht gestartet.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bot, ListChecks, Power, ScrollText } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { AGENTS, AGENT_IDS, agentLabel, agentPath } from "@/lib/ai/agents";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { Standup } from "@/components/agents/Standup";
import { localTeam, readyLater } from "@/lib/ki-team/local";

export default async function AgentsPage() {
  const { t, locale } = await getMessages();
  const ta = t.agents;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "de-DE", { dateStyle: "medium" });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Bot className="h-6 w-6 text-brand" aria-hidden /> {ta.title}
        </h1>
        <p className="text-sm text-neutral-600">{ta.intro}</p>
        {viewer.isAdmin && viewer.viewAdmin && (
          <Link href="/ki-team/protokoll" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
            <ScrollText className="h-4 w-4" aria-hidden /> {t.agentLog.title}
          </Link>
        )}
        {viewer.isAdmin && viewer.viewAdmin && (
          <Link href="/ki-team/steuerung" className="ml-4 mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
            <Power className="h-4 w-4" aria-hidden /> {t.kiControl.title}
          </Link>
        )}
      </div>
      {viewer.isAdmin && viewer.viewAdmin && <Standup t={ta.standup} badge={ta.badge} locale={locale} />}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {AGENT_IDS.map((id) => {
          const a = AGENTS[id];
          const txt = ta[id];
          return (
            <li key={id}>
              <Link href={agentPath(id)} className="card flex gap-4 p-4 transition-colors hover:border-brand/50">
                <AgentAvatar agent={a} size="md" label={ta.badge} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {agentLabel(a)}
                    <span className="ml-2 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">{txt.role}</span>
                  </p>
                  <p className="mt-1 line-clamp-3 text-sm text-neutral-600">{txt.about}</p>
                  <p className="mt-2 text-xs text-neutral-500">
                    {ta.since.replace("{date}", date(a.since))}
                    {!a.avatar && <> · {ta.noPortrait}</>}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* KI-Team Marketing (WICH-7.2) */}
      <section id="marketing" className="scroll-mt-20 space-y-3 pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{ta.team.title}</h2>
            <p className="max-w-3xl text-sm text-neutral-600">{ta.team.intro}</p>
          </div>
          <Link href="/ki-team/marketing/aufgaben" className="btn btn-secondary">
            <ListChecks className="h-4 w-4" aria-hidden /> {ta.team.allTasks}
          </Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {localTeam(locale).map((a) => (
            <li key={a.id}>
              <Link href={`/ki-team/marketing/${a.id}`} className="card flex h-full gap-4 p-4 transition-colors hover:border-brand/50">
                <AgentAvatar agent={a} size="md" label={ta.badge} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {agentLabel(a)}
                    <span className="ml-2 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">{a.role}</span>
                  </p>
                  <p className="mt-1 line-clamp-3 text-sm text-neutral-600">{a.about}</p>
                  <p className="mt-2 text-xs text-neutral-500">
                    {ta.team.notStarted} · {readyLater(a.tasks, ta.team.tasksCount, ta.team.tasksPaused)}
                    {!a.avatar && <> · {ta.noPortrait}</>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
