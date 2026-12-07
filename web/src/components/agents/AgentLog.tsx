// Protokoll der KI-Assistenten als Liste – auf /ki-team/protokoll (alle) und auf der Karte eines
// Marketing-Assistenten (nur er). Nur was der Assistent getan hat, keine Gesprächsinhalte. Nur Admins sehen es.
// Daten: ai_agent_actions_all (0050) bzw. ai_agent_actions_list (0039).
import Link from "next/link";
import { Activity, BookOpen, LifeBuoy, ListPlus, PencilLine, Send, Wrench } from "lucide-react";
import type { Messages } from "@/i18n/config";
import { agentLabel } from "@/lib/ai/agents";
import { agentName } from "@/lib/ki-team/route";

export type LogRow = {
  id: string;
  agent?: string;
  kind: string;
  person_name: string | null;
  ticket_key: string | null;
  ticket_title?: string | null;
  detail: { message?: string; step?: string; pages?: { title: string; path: string }[]; tickets?: string[]; text?: string; text_en?: string };
  created_at: string;
};

const ICON = { wiki_fix: BookOpen, ticket_solution: Wrench, ticket_suggested: LifeBuoy, ticket_created: ListPlus, ticket_updated: PencilLine } as const;

export function AgentLog({ rows, t, locale, showAgent = true }: { rows: LogRow[]; t: Messages; locale: string; showAgent?: boolean }) {
  const ta = t.agents;
  const tl = t.agentLog;
  const fmt = (s: string) =>
    new Date(s).toLocaleString(locale === "en" ? "en-GB" : "de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });
  if (rows.length === 0) return <p className="text-sm text-neutral-500">{tl.empty}</p>;

  return (
    <ul className="divide-y divide-neutral-100">
      {rows.map((a) => {
        // Meldung auf dem Weg einer Aufgabe (WICH-7.3): „Theo (KI) meldet: fertig“
        const message = a.detail?.message;
        // progress line from the service (0066): what the assistant is doing, like the server log
        const prog = a.kind === "progress" ? (locale === "en" && a.detail?.text_en) || a.detail?.text || "" : null;
        const Icon = prog != null ? Activity : message ? Send : ICON[a.kind as keyof typeof ICON] ?? LifeBuoy;
        const what = prog != null ? prog : message
          ? tl.reports.replace("{text}", message in t.route.messages ? t.route.messages[message as keyof typeof t.route.messages] : message)
          : ta.kinds[a.kind as keyof typeof ta.kinds] ?? a.kind;
        const step = a.detail?.step && a.detail.step in t.route.steps ? t.route.steps[a.detail.step as keyof typeof t.route.steps] : null;
        return (
          <li key={a.id} className="flex gap-3 py-2 text-sm">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
            <div className="min-w-0 flex-1">
              <p>
                {showAgent && a.agent && <b className="mr-1">{agentLabel({ name: agentName(a.agent) ?? a.agent })}</b>}
                <span className={showAgent ? "text-neutral-700" : "font-medium"}>{what}</span>
                {a.ticket_key && (
                  <>
                    {" · "}
                    <Link href={`/tickets/${a.ticket_key}`} className="font-mono text-brand hover:underline">
                      {a.ticket_key}
                    </Link>
                    {a.ticket_title && <span className="text-neutral-600"> {a.ticket_title}</span>}
                  </>
                )}
              </p>
              <p className="text-xs text-neutral-500">
                {fmt(a.created_at)}
                {step && <> · {tl.atStep.replace("{step}", step)}</>}
                {a.person_name && <> · {message ? tl.triggeredBy.replace("{name}", a.person_name) : ta.forPerson.replace("{name}", a.person_name)}</>}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
