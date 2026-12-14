// /ki-team/<id> – Profil eines KI-Agenten (WICH-6.7): Porträt, Aufgabe, was er kann und was nicht, Zahlen der
// letzten 30 Tage (für alle). Nur Admins: Gespräch mit dem Agenten (Text oder Sprache) und das Protokoll –
// nur was der Agent getan hat, keine Gesprächsinhalte.
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArrowLeft, Ban, BookOpen, Check, LifeBuoy, ListPlus, PencilLine, Wrench } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { AGENTS, agentIdFromSlug, agentLabel, agentPath, isAgentId } from "@/lib/ai/agents";
import type { AgentActionKind } from "@/lib/ai/agentLog";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { OpenChatButton } from "@/components/agents/OpenChatButton";
import { AgentChat } from "@/components/agents/AgentChat";

type Action = {
  id: string;
  kind: AgentActionKind;
  person_name: string | null;
  ticket_key: string | null;
  detail: { pages?: { title: string; path: string }[]; tickets?: string[]; category?: string; priority?: string; series?: string };
  created_at: string;
};

const KINDS: AgentActionKind[] = ["wiki_fix", "ticket_solution", "ticket_suggested", "ticket_created", "ticket_updated"];
const KIND_ICON = { wiki_fix: BookOpen, ticket_solution: Wrench, ticket_suggested: LifeBuoy, ticket_created: ListPlus, ticket_updated: PencilLine } as const;

export default async function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = await params;
  // old addresses with the internal id (/ki-team/felix, /ki-team/lena) → the address with the public name (AUF-6)
  if (isAgentId(slug)) permanentRedirect(agentPath(slug));
  const id = agentIdFromSlug(slug);
  if (!id) notFound();
  const { t, locale } = await getMessages();
  const ta = t.agents;
  const txt = ta[id];
  const agent = AGENTS[id];
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const seesLog = viewer.isAdmin && viewer.viewAdmin; // „Ansicht als“ eine Kollegin zeigt es wie bei ihr
  const fill = (s: string) => s.replaceAll("{name}", agentLabel(agent));
  const fmt = locale === "en" ? "en-GB" : "de-DE";

  const supabase = await createClient();
  const [{ data: statRows }, log] = await Promise.all([
    supabase.rpc("ai_agent_stats", { p_agent: id }),
    seesLog ? supabase.rpc("ai_agent_actions_list", { p_agent: id, p_limit: 100 }) : Promise.resolve(null),
  ]);
  if (log?.error) console.error(`[ki-agenten] ${log.error.message}`);
  const stats = new Map(((statRows ?? []) as { kind: string; n: number }[]).map((r) => [r.kind, Number(r.n)]));
  const actions = (log?.data ?? []) as Action[];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/ki-team" className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-brand">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {ta.back}
      </Link>

      {agent.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- statisches Foto aus /public
        <img
          src={agent.photo}
          alt={ta.photoAlt.replace("{name}", agentLabel(agent))}
          className="h-56 w-full rounded-xl object-cover object-[60%_30%] sm:h-72"
        />
      )}
      <div className="card flex flex-col gap-5 p-5 sm:flex-row">
        <AgentAvatar agent={agent} size="lg" label={ta.badge} />
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="text-2xl font-bold">
            {agentLabel(agent)}
            <span className="ml-2 align-middle rounded-md bg-neutral-100 px-2 py-0.5 text-sm font-medium text-neutral-700">{txt.role}</span>
          </h1>
          <p className="text-sm text-neutral-700">{txt.about}</p>
          <p className="text-xs text-neutral-500">
            {ta.since.replace("{date}", new Date(agent.since).toLocaleDateString(fmt, { dateStyle: "medium" }))}
            {!agent.avatar && <> · {ta.noPortrait}</>}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="card p-4">
          <h2 className="mb-2 font-semibold">{fill(ta.skills)}</h2>
          <ul className="space-y-1.5 text-sm text-neutral-700">
            {txt.skills.map((s) => (
              <li key={s} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-700" aria-hidden /> {s}
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 font-semibold">{fill(ta.limits)}</h2>
          <ul className="space-y-1.5 text-sm text-neutral-700">
            {txt.limits.map((s) => (
              <li key={s} className="flex gap-2">
                <Ban className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden /> {s}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">{fill(ta.howTo)}</h2>
        <p className="text-sm text-neutral-700">{txt.howToText}</p>
        <OpenChatButton label={ta.openChat} />
      </section>

      {seesLog && <AgentChat agent={agent} t={ta.chat} badge={ta.badge} locale={locale} />}

      <section className="card p-4">
        <h2 className="mb-3 font-semibold">{ta.stats}</h2>
        <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
          {KINDS.map((k) => (
            <div key={k} className="rounded-md bg-neutral-50 p-3">
              <dd className="text-2xl font-bold text-neutral-900">{stats.get(k) ?? 0}</dd>
              <dt className="text-xs text-neutral-600">{ta.kinds[k]}</dt>
            </div>
          ))}
        </dl>
      </section>

      <section className="card p-4">
        <h2 className="font-semibold">{ta.log}</h2>
        {!seesLog ? (
          <p className="mt-1 text-sm text-neutral-500">{ta.logAdminOnly}</p>
        ) : (
          <>
            <p className="mb-3 text-xs text-neutral-500">{fill(ta.logIntro)}</p>
            {log?.error ? (
              <p className="text-sm text-red-700">{ta.logError}</p>
            ) : actions.length === 0 ? (
              <p className="text-sm text-neutral-500">{ta.logEmpty}</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {actions.map((a) => {
                  const Icon = KIND_ICON[a.kind] ?? LifeBuoy;
                  return (
                    <li key={a.id} className="flex gap-3 py-2 text-sm">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p>
                          <span className="font-medium">{ta.kinds[a.kind] ?? a.kind}</span>
                          {a.person_name && <span className="text-neutral-600"> · {ta.forPerson.replace("{name}", a.person_name)}</span>}
                          {a.ticket_key && (
                            <>
                              {" · "}
                              <Link href={`/tickets/${a.ticket_key}`} className="font-mono text-brand hover:underline">
                                {a.ticket_key}
                              </Link>
                            </>
                          )}
                          {a.kind === "ticket_suggested" && a.detail.priority && (
                            <span className="text-neutral-600">
                              {" · "}
                              {a.detail.series ?? t.tickets.categories[a.detail.category as keyof typeof t.tickets.categories] ?? a.detail.category}
                              {", "}
                              {t.tickets.priorities[a.detail.priority as keyof typeof t.tickets.priorities] ?? a.detail.priority}
                            </span>
                          )}
                        </p>
                        {a.detail.tickets?.length ? (
                          <p className="truncate text-xs text-neutral-500">
                            {a.detail.tickets.map((k, i) => (
                              <span key={k}>
                                {i > 0 && ", "}
                                <Link href={`/tickets/${k}`} className="font-mono hover:text-brand hover:underline">
                                  {k}
                                </Link>
                              </span>
                            ))}
                          </p>
                        ) : null}
                        {a.detail.pages?.length ? (
                          <p className="truncate text-xs text-neutral-500">
                            {ta.pages}:{" "}
                            {a.detail.pages.map((p, i) => (
                              <span key={p.path}>
                                {i > 0 && ", "}
                                <Link href={`/wiki/${p.path}`} className="hover:text-brand hover:underline">
                                  {p.title}
                                </Link>
                              </span>
                            ))}
                          </p>
                        ) : null}
                      </div>
                      <time className="shrink-0 text-xs text-neutral-500" dateTime={a.created_at}>
                        {new Date(a.created_at).toLocaleString(fmt, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" })}
                      </time>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
