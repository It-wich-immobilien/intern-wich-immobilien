// /ki-team/protokoll – was alle KI-Assistenten getan haben (Felix, Lena, KI-Team Marketing), neueste zuerst.
// Nur Admins mit Authenticator; nur Taten, keine Gesprächsinhalte. Filter: Assistent (?ki=) und Zeitraum (?tage=).
// Daten: ai_agent_actions_all (0050).
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ScrollText } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { AGENT_IDS, AGENTS, agentLabel } from "@/lib/ai/agents";
import { MARKETING_TEAM } from "@/lib/ki-team/marketing";
import { AgentLog, type LogRow } from "@/components/agents/AgentLog";

const DAYS = [7, 30, 90] as const;

export default async function AgentLogPage({ searchParams }: { searchParams: Promise<{ ki?: string; tage?: string }> }) {
  const { t, locale } = await getMessages();
  const tl = t.agentLog;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { ki = "", tage } = await searchParams;
  const days = DAYS.includes(Number(tage) as (typeof DAYS)[number]) ? Number(tage) : 30;
  const agents = [
    ...AGENT_IDS.map((id) => ({ id: id as string, name: agentLabel(AGENTS[id]) })),
    ...MARKETING_TEAM.map((a) => ({ id: a.id, name: agentLabel(a) })),
  ];
  const agent = agents.some((a) => a.id === ki) ? ki : "";

  const allowed = viewer.isAdmin && viewer.viewAdmin;
  let rows: LogRow[] = [];
  let failed = false;
  if (allowed) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("ai_agent_actions_all", { p_agent: agent || null, p_days: days, p_limit: 300 });
    if (error) {
      console.error("[ki-protokoll]", error.message);
      failed = true;
    }
    rows = (data ?? []) as LogRow[];
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/ki-team" className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {t.agents.title}
      </Link>
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ScrollText className="h-6 w-6 text-brand" aria-hidden /> {tl.title}
        </h1>
        <p className="text-sm text-neutral-600">{tl.intro}</p>
      </header>

      {!allowed ? (
        <p className="card p-4 text-sm text-neutral-600">{t.agents.logAdminOnly}</p>
      ) : (
        <>
          <form className="card flex flex-wrap items-end gap-3 p-3 text-sm">
            <label className="space-y-1">
              <span className="block text-xs text-neutral-500">{tl.assistant}</span>
              <select name="ki" defaultValue={agent} className="field py-1.5">
                <option value="">{tl.all}</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-neutral-500">{tl.period}</span>
              <select name="tage" defaultValue={String(days)} className="field py-1.5">
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {tl.days.replace("{n}", String(d))}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn-secondary py-1.5">
              {tl.show}
            </button>
          </form>
          <section className="card p-4">
            <p className="mb-2 text-xs text-neutral-500">{tl.count.replace("{n}", String(rows.length))}</p>
            {failed ? <p className="text-sm text-red-700">{t.agents.logError}</p> : <AgentLog rows={rows} t={t} locale={locale} />}
          </section>
        </>
      )}
    </div>
  );
}
