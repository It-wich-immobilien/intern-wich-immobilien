// Daily Stand-up der KI-Agenten (WICH-6.7) – oben auf /ki-team, nur für Admins.
// Jeder Agent: Erledigt · Offen · Als Nächstes. Automatisch jeden Tag um 9:00, dazwischen „Status abrufen“.
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AGENTS, agentLabel, agentPath, isAgentId } from "@/lib/ai/agents";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { StandupRefresh } from "@/components/agents/StandupRefresh";
import type { Messages } from "@/i18n/config";

type Latest = {
  id: string;
  kind: "auto" | "manual";
  created_by_name: string | null;
  period_from: string;
  reports: { agent: string; done: string; open: string; next: string }[];
  created_at: string;
};

export async function Standup({ t, badge, locale }: { t: Messages["agents"]["standup"]; badge: string; locale: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ai_standup_latest");
  if (error) console.error(`[Stand-up] ${error.message}`);
  const s = ((data ?? []) as Latest[])[0];
  const fmt = locale === "en" ? "en-GB" : "de-DE";
  const when = (iso: string) => new Date(iso).toLocaleString(fmt, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

  return (
    <section className="card space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarClock className="h-5 w-5 text-brand" aria-hidden /> {t.title}
          </h2>
          <p className="text-xs text-neutral-500">
            {s
              ? (s.kind === "auto" ? t.auto : t.manual.replace("{name}", s.created_by_name ?? "–")).replace("{when}", when(s.created_at)) +
                " · " +
                t.since.replace("{when}", when(s.period_from))
              : t.none}
          </p>
        </div>
        <StandupRefresh t={t} />
      </div>
      {s && (
        <ul className="space-y-4">
          {s.reports.filter((r) => isAgentId(r.agent)).map((r) => {
            const a = AGENTS[r.agent as keyof typeof AGENTS];
            return (
              <li key={r.agent} className="rounded-lg border border-neutral-200 p-3">
                <Link href={agentPath(a.id)} className="mb-2 flex w-fit items-center gap-2 font-semibold hover:text-brand">
                  <AgentAvatar agent={a} size="sm" label={badge} /> {agentLabel(a)}
                </Link>
                <div className="grid gap-3 md:grid-cols-3 [&_.prose]:text-sm">
                  {([
                    [t.done, r.done],
                    [t.open, r.open],
                    [t.next, r.next],
                  ] as const).map(([label, md]) => (
                    <div key={label}>
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
                      <MarkdownContent markdown={md} />
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
