// Aufgaben des KI-Teams Marketing als Tabelle (WICH-7.2) – auf der Karte eines KI-Assistenten und auf der Seite „Aufgaben im Marketing“.
// Fachwissen verlinkt auf die Wiki-Seite (WICH-7.1); ohne Seite steht „noch keine Seite“.
// „Später“ (Nr. 56–111, nicht freigegeben): nur Nummer, Name und KI-Assistent – keine alte Beschreibung, kein „Fachwissen fehlt“ (BUG-2/BUG-3).
import Link from "next/link";
import type { Messages } from "@/i18n/config";
import { agentLabel } from "@/lib/ai/agents";
import { FIRST_LOOP, teamAssistant, type TeamTask } from "@/lib/ki-team/marketing";
import { blockLabel, pausedNote } from "@/lib/ki-team/local";
import { startable } from "@/lib/ki-team/route";
import { Play } from "lucide-react";

type T = Messages["agents"]["team"]["catalog"];
// Erstfreigabe-Quote je Aufgabe (ki_route_stats, WICH-7.3)
export type RouteStats = Map<number, { approved: number; first_pass: number; open: number }>;
type R = Messages["route"];

export function TeamTaskTable({
  tasks,
  t,
  locale,
  showAssistant = true,
  route,
  stats,
}: {
  tasks: TeamTask[];
  t: T;
  locale: string;
  showAssistant?: boolean;
  route?: R; // mit Texten: „Starten“ bei startbaren Aufgaben und die Erstfreigabe-Quote
  stats?: RouteStats;
}) {
  if (!tasks.length) return <p className="card p-6 text-sm text-neutral-500">{t.none}</p>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-neutral-200 text-left text-xs text-neutral-500">
          <tr>
            <th className="px-3 py-2 font-medium">{t.colNr}</th>
            <th className="px-3 py-2 font-medium">{t.colTask}</th>
            {showAssistant && <th className="px-3 py-2 font-medium">{t.assistant}</th>}
            <th className="px-3 py-2 font-medium">{t.colKind}</th>
            <th className="px-3 py-2 font-medium">{t.colKnowledge}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {tasks.map((x) => {
            const a = x.assistant ? teamAssistant(x.assistant) : null;
            return (
              <tr key={x.nr} className="align-top">
                <td className="px-3 py-2 tabular-nums text-neutral-500">{x.nr}</td>
                <td className="px-3 py-2">
                  <p className="font-medium">
                    {x.name}
                    {FIRST_LOOP.includes(x.nr) && (
                      <span className="ml-2 rounded bg-brand/10 px-1.5 py-0.5 text-[11px] font-medium text-brand">{t.firstLoop}</span>
                    )}
                    {!x.approved && <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-600">{t.draftBadge}</span>}
                  </p>
                  {x.approved && <p className="mt-0.5 text-xs text-neutral-600">{x.text}</p>}
                  <p className="mt-0.5 text-[11px] text-neutral-400">{blockLabel(x.block, locale)}</p>
                  {route && startable(x.nr) && (
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                      <Link href={`/ki-team/marketing/starten?nr=${x.nr}`} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                        <Play className="h-3.5 w-3.5" aria-hidden /> {route.start}
                      </Link>
                      {stats?.get(x.nr)?.approved ? (
                        <span className="text-neutral-500">
                          {route.rate
                            .replace("{pct}", String(Math.round((100 * stats.get(x.nr)!.first_pass) / stats.get(x.nr)!.approved)))
                            .replace("{n}", String(stats.get(x.nr)!.approved))}
                        </span>
                      ) : null}
                    </p>
                  )}
                </td>
                {showAssistant && (
                  <td className="whitespace-nowrap px-3 py-2">
                    {a ? (
                      <Link href={`/ki-team/marketing/${a.id}`} className="hover:text-brand hover:underline">
                        {agentLabel(a)}
                      </Link>
                    ) : (
                      <span className="text-neutral-400">{t.unassigned}</span>
                    )}
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-2 text-xs">{x.approved ? t.kinds[(x.kind ?? "open") as keyof typeof t.kinds] : "–"}</td>
                <td className="px-3 py-2 text-xs">
                  {!x.approved ? (
                    pausedNote(x.knowledgeState, locale) ? (
                      <span className="text-amber-800">{pausedNote(x.knowledgeState, locale)}</span>
                    ) : (
                      <span className="text-neutral-400">–</span>
                    )
                  ) : x.knowledge.length ? (
                    <ul className="space-y-0.5">
                      {x.knowledge.map((k) => (
                        <li key={k.name}>
                          {k.path ? (
                            <Link href={`/wiki/${k.path}`} className="text-brand hover:underline">
                              {k.name}
                            </Link>
                          ) : (
                            <span className="text-neutral-500">
                              {k.name} ({t.noPage})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-amber-700">{x.knowledgeState.includes("zurück") ? t.knowledgeLater : t.knowledgeMissing}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
