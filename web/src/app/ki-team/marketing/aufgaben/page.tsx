// /ki-team/marketing/aufgaben – alle Aufgaben im Marketing (WICH-7.2): Nr., Aufgabe, KI-Assistent, Art, Fachwissen.
// Filter über die Adresse (?bereich=…&ki=…&stand=freigegeben|entwurf&q=…), damit man einen Filter verlinken kann.
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ListChecks } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { agentLabel } from "@/lib/ai/agents";
import { TeamTaskTable } from "@/components/agents/TeamTaskTable";
import { routeStats } from "@/lib/ki-team/routeStats";
import { MARKETING_TASKS, MARKETING_TEAM } from "@/lib/ki-team/marketing";
import { blockLabel, localTasks, localTeam } from "@/lib/ki-team/local";

type Search = { bereich?: string; ki?: string; stand?: string; q?: string };

export default async function MarketingTasksPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { t, locale } = await getMessages();
  const tm = t.agents.team;
  const tc = tm.catalog;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const p = await searchParams;
  const blocks = [...new Set(MARKETING_TASKS.map((x) => x.block))];
  const bereich = blocks.includes(p.bereich ?? "") ? p.bereich! : "";
  const ki = p.ki === "keiner" || MARKETING_TEAM.some((a) => a.id === p.ki) ? p.ki! : "";
  const stand = p.stand === "freigegeben" || p.stand === "entwurf" ? p.stand : "";
  const q = (p.q ?? "").trim().toLowerCase().slice(0, 80);

  const list = localTasks(locale).filter(
    (x) =>
      (!bereich || x.block === bereich) &&
      (!ki || (ki === "keiner" ? !x.assistant : x.assistant === ki)) &&
      (!stand || (stand === "freigegeben" ? x.approved : !x.approved)) &&
      (!q || `${x.nr} ${x.name} ${x.approved ? x.text : ""}`.toLowerCase().includes(q)),
  );
  const field = "field mt-1 block py-1.5 text-sm";

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/ki-team" className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {tm.back}
      </Link>
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ListChecks className="h-6 w-6 text-brand" aria-hidden /> {tc.title}
        </h1>
        <p className="max-w-3xl text-sm text-neutral-600">{tc.intro}</p>
      </div>

      <form className="card flex flex-wrap items-end gap-3 p-3">
        <label className="text-xs text-neutral-500">
          {tc.search}
          <input name="q" defaultValue={p.q ?? ""} className={field + " w-48"} />
        </label>
        <label className="text-xs text-neutral-500">
          {tc.block}
          <select name="bereich" defaultValue={bereich} className={field}>
            <option value="">{tc.any}</option>
            {blocks.map((b) => (
              <option key={b} value={b}>
                {blockLabel(b, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {tc.assistant}
          <select name="ki" defaultValue={ki} className={field}>
            <option value="">{tc.any}</option>
            {localTeam(locale).map((a) => (
              <option key={a.id} value={a.id}>
                {agentLabel(a)} · {a.role}
              </option>
            ))}
            <option value="keiner">{tc.unassigned}</option>
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {tc.status}
          <select name="stand" defaultValue={stand} className={field}>
            <option value="">{tc.any}</option>
            <option value="freigegeben">{tc.approved}</option>
            <option value="entwurf">{tc.draft}</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary px-3 py-1.5 text-sm">
          {tc.filter}
        </button>
        {(bereich || ki || stand || q) && (
          <Link href="/ki-team/marketing/aufgaben" className="btn btn-ghost px-3 py-1.5 text-sm">
            {tc.reset}
          </Link>
        )}
      </form>

      <p className="text-xs text-neutral-500">{tc.count.replace("{n}", String(list.length)).replace("{total}", String(MARKETING_TASKS.length))}</p>
      <TeamTaskTable tasks={list} t={tc} locale={locale} route={t.route} stats={await routeStats()} />
    </div>
  );
}
