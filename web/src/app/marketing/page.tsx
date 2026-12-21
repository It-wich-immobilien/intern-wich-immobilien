// /marketing – Marketing-Dashboard (erste Fassung, Wunsch Niclas 01.12.2026 / WICH-7.8):
// alle offenen Freigaben auf einen Blick, mit Ergebnis und Paulas Urteil, ein Klick „Freigeben“ oder „Ändern lassen“
// – auch vom Handy. Darunter: was ich umsetzen muss, wo eine Antwort von mir fehlt, woran das KI-Team gerade
// arbeitet, zuletzt erledigt und die Erstfreigabe-Quote (letzte 20). Freigeben geht auch im Ticket.
// 02.12.2026 (Caleb): „Wartet auf deine Antwort“ als eigene Karten mit Antwortfeld wie bei den Freigaben;
// Ticketnummer als gut lesbarer Knopf „Ticket öffnen“.
// 04.12.2026 (Caleb): two tabs for admins – "KI-Team" (everything above) and "Kennzahlen" (marketing KPIs from
// Meta + VibeTrack, components/marketing/KennzahlenSection.tsx). Others see only the AI team view, without tabs.
// 04.12.2026 (Caleb): third tab "Anton lernt" (components/marketing/AntonTraining.tsx, 0064).
// 08.12.2026 (Caleb, WICH-7.8): new first tab "Heute" for admins (components/marketing/HeuteSection.tsx, 0080) –
// what needs me today, biggest impact first. The AI team view moved to ?tab=team. Others see only the AI team view.
// Daten: it_tickets / it_ticket_versions mit dem Login der Person (Zeilenschutz), Aktionen: lib/ki-team/routeActions.ts.
import Link from "next/link";
import { GlideTabs } from "@/components/ui/motion/GlideTabs";
import { redirect } from "next/navigation";
import { Bot, CalendarCheck, CalendarRange, Check, CircleHelp, GalleryHorizontal, GraduationCap, ExternalLink, Megaphone, Pencil, Send, ShieldAlert, ShieldCheck, TrendingUp, Wrench } from "lucide-react";
import { AD_VIEWS, KennzahlenSection, KPI_SORTS, type AdView, type KpiSort } from "@/components/marketing/KennzahlenSection";
import { AntonTraining } from "@/components/marketing/AntonTraining";
import { AD_CATEGORIES, AD_ORDERS, AD_STATES, AdsList, type AdCategory, type AdOrder, type AdState } from "@/components/marketing/AdsList";
import { HeuteSection, ZEITEN } from "@/components/marketing/HeuteSection";
import { PlanSection } from "@/components/marketing/PlanSection";
import { AntonUebersicht } from "@/components/ki-team/AntonUebersicht";
import { EntscheidungKarte } from "@/components/ki-team/EntscheidungKarte";
import { FormattedText } from "@/components/ui/FormattedText";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { agentLabel } from "@/lib/ai/agents";
import { agentName, routeTask } from "@/lib/ki-team/route";
import { TASKS_EN } from "@/lib/ki-team/marketing.en";
import { aiTitel } from "@/lib/marketing/heute";
import { routeStats } from "@/lib/ki-team/routeStats";
import { routeAnswer, routeApprove, routeChange, routeDone, routeSubmit } from "@/lib/ki-team/routeActions";
import { RouteAutoRefresh } from "@/components/ki-team/RouteAutoRefresh";
import { GermanHint } from "@/components/ui/GermanHint";
import { Alert } from "@/components/ui/Alert";

type Task = {
  id: string;
  key: string;
  title: string;
  team_task: number;
  route_step: "ki" | "pruefung" | "freigabe" | "umsetzen" | "erledigt";
  route_writer: string | null;
  route_checker: string | null;
  route_details: Record<string, unknown>;
  route_waiting: "angabe" | "wissen" | "zuordnung" | null;
  route_question: string | null;
  route_first_pass: boolean | null;
  updated_at: string;
};
type Version = { ticket_id: string; nr: number; body: string; body_en?: string | null; author_agent: string | null; check_result: "frei" | "nicht_frei" | null; check_note: string | null; check_note_en?: string | null; request: string | null };

const COLS = "id, key, title, team_task, route_step, route_writer, route_checker, route_details, route_waiting, route_question, route_first_pass, updated_at";

export default async function MarketingDashboard({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string; alle?: string; tab?: string; sort?: string; q?: string; zr?: string; von?: string; bis?: string; ziel?: string; plan?: string; kat?: string; lk?: string; zuordnen?: string; zeit?: string; sicht?: string; wer?: string; w?: string; search?: string; state?: string; category?: string; order?: string; page?: string }> }) {
  const { t, locale } = await getMessages();
  const tm = t.marketing_dash;
  const tr = t.route;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { ok, fehler, alle, tab, sort, q, zr, von, bis, ziel, plan, kat, lk, zuordnen, zeit, sicht, wer, w, search, state, category, order, page } = await searchParams;
  const all = viewer.isAdmin && alle === "1"; // Admins: auch Freigaben anderer sehen
  const isAdmin = viewer.isAdmin && viewer.viewAdmin;

  // tabs (admins only): link styled as active/inactive
  const tabs = (active: "heute" | "plan" | "team" | "kennzahlen" | "ads" | "training") =>
    isAdmin ? (
      <GlideTabs group="marketing" label={tm.title} className="tabs-sticky flex gap-2 border-b border-neutral-200 pt-2 dark:border-neutral-800">
        {([
          ["heute", "/marketing", CalendarCheck, tm.tabToday],
          ["plan", "/marketing?tab=plan", CalendarRange, tm.tabPlan],
          ["team", "/marketing?tab=team", Bot, tm.tabTeam],
          ["kennzahlen", "/marketing?tab=kennzahlen", TrendingUp, tm.tabKpi],
          ["ads", "/marketing?tab=ads", GalleryHorizontal, tm.tabAds],
          ["training", "/marketing?tab=training", GraduationCap, tm.tabTraining],
        ] as const).map(([key, href, Icon, label]) => (
          <Link
            key={key}
            href={href}
            aria-current={active === key ? "page" : undefined}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${
              active === key ? "border-transparent text-brand" : "border-transparent text-neutral-600 hover:text-neutral-900 dark:hover:text-neutral-200"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden /> {label}
          </Link>
        ))}
      </GlideTabs>
    ) : null;

  // "Heute" is the first tab for admins (also without ?tab)
  if (isAdmin && (!tab || tab === "heute")) {
    const z = Number(zeit);
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Megaphone className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
          </h1>
        </header>
        {tabs("heute")}
        {ok === "hebel" && <Alert kind="success">{t.marketing_heute.hebel.saved}</Alert>}
        {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}
        <HeuteSection zeit={(ZEITEN as readonly number[]).includes(z) ? z : null} viewerId={viewer.id} viewerName={viewer.name} isAdmin={isAdmin} />
      </div>
    );
  }
  // Plan › Woche / › Wo es hängt (WICH-7.8, Fassung 6)
  if (isAdmin && tab === "plan") {
    const wn = Number(w ?? 0);
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Megaphone className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
          </h1>
        </header>
        {tabs("plan")}
        {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}
        <PlanSection
          sicht={sicht === "haengt" ? "haengt" : "woche"}
          wer={wer === "alle" ? "alle" : "meine"}
          w={Number.isInteger(wn) ? Math.max(-8, Math.min(8, wn)) : 0}
          viewerId={viewer.id}
        />
      </div>
    );
  }
  if (isAdmin && tab === "kennzahlen") {
    const kpiSort: KpiSort = KPI_SORTS.includes(sort as KpiSort) ? (sort as KpiSort) : "ausgaben";
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Megaphone className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
          </h1>
        </header>
        {tabs("kennzahlen")}
        {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}
        <KennzahlenSection sort={kpiSort} trichter={{ q, zr, von, bis, ziel, plan }} kat={AD_VIEWS.includes(kat as AdView) ? (kat as AdView) : "verkaeufer"} lk={lk === "12m" ? "12m" : "jahr"} zuordnen={zuordnen} />
      </div>
    );
  }
  // 10.12.2026 (Caleb, WICH-23): every Meta ad, searchable – running, paused, completed, best (0089)
  if (isAdmin && tab === "ads") {
    const pick = <T extends string>(list: readonly T[], v: string | undefined, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
    const adsParams = {
      search: (search ?? "").slice(0, 100),
      state: pick<AdState>(AD_STATES, state, "all"),
      category: pick<AdCategory>(AD_CATEGORIES, category, "marketing"),
      order: pick<AdOrder>(AD_ORDERS, order, "best"),
      page: Math.max(1, Math.min(Number.parseInt(page ?? "1", 10) || 1, 500)),
    };
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Megaphone className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
          </h1>
        </header>
        {tabs("ads")}
        <AdsList params={adsParams} />
      </div>
    );
  }
  // 04.12.2026 (Caleb): "Anton lernt" – feedback statistics and lessons (0064)
  if (isAdmin && tab === "training") {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Megaphone className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
          </h1>
        </header>
        {tabs("training")}
        {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}
        <AntonTraining />
      </div>
    );
  }
  const supabase = await createClient();
  const base = () => supabase.from("it_tickets").select(COLS).not("team_task", "is", null).is("deleted_at", null).is("parent_id", null);

  let approvalsQ = base().eq("route_step", "freigabe").is("route_waiting", null).order("updated_at", { ascending: false }); // newest on top (Caleb 08.12.2026)
  if (!all) approvalsQ = approvalsQ.eq("route_approver", viewer.id);
  const [{ data: a }, { data: impl }, { data: wait }, { data: work }, { data: done }, stats] = await Promise.all([
    approvalsQ,
    base().eq("route_step", "umsetzen").eq("assignee", viewer.id).order("updated_at", { ascending: false }),
    base().not("route_waiting", "is", null).eq("assignee", viewer.id).order("updated_at", { ascending: false }),
    base().in("route_step", ["ki", "pruefung"]).is("route_waiting", null).order("updated_at", { ascending: false }).limit(20),
    base().eq("route_step", "erledigt").order("updated_at", { ascending: false }).limit(5),
    routeStats(),
  ]);
  const approvals = (a ?? []) as Task[];
  const waits = (wait ?? []) as Task[];
  const withVersions = [...approvals, ...waits];
  const { data: vs } = withVersions.length
    ? await supabase.from("it_ticket_versions").select("ticket_id, nr, body, body_en, author_agent, check_result, check_note, check_note_en, request").in("ticket_id", withVersions.map((x) => x.id)).order("nr", { ascending: false })
    : { data: [] };
  const latest = new Map<string, Version>();
  for (const v of (vs ?? []) as Version[]) if (!latest.has(v.ticket_id)) latest.set(v.ticket_id, v);

  const en = locale === "en";
  const taskName = (nr: number) => (en ? TASKS_EN[nr]?.[0] : null) ?? routeTask(nr)?.name ?? `#${nr}`;
  const ai = (id: string | null) => (id ? agentLabel({ name: agentName(id) ?? id }) : "");
  // short title as on "Heute" (Caleb 15.12.2026); the full brief folds out, closed by default
  const titel = aiTitel(t, locale);
  const briefBox = (x: Task) => {
    if (x.team_task === 14) return null;
    const parts = Object.entries(x.route_details ?? {})
      .filter(([k, v]) => typeof v === "string" && v.trim() && !k.startsWith("pending_"))
      .map(([, v]) => v as string);
    if (!parts.length || parts.join(" · ") === titel(x)) return null;
    return (
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-neutral-600 hover:text-brand">{tm.showBrief}</summary>
        <div className="mt-2 space-y-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-neutral-700 dark:bg-neutral-800/50 dark:text-neutral-200">
          {parts.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </details>
    );
  };
  const fmt = (s: string) => new Date(s).toLocaleString(en ? "en-GB" : "de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });
  const hidden = (x: Task, anchor = "freigaben") => (
    <>
      <input type="hidden" name="id" value={x.id} />
      <input type="hidden" name="key" value={x.key} />
      <input type="hidden" name="back" value="marketing" />
      <input type="hidden" name="anchor" value={anchor} />
    </>
  );
  // gut lesbarer Knopf zum Ticket (vorher kleine graue Nummer)
  const ticketLink = (x: Task) => (
    <Link
      href={`/tickets/${x.key}`}
      title={tm.openTicket}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-semibold text-brand hover:border-brand hover:bg-brand/5 dark:bg-neutral-900"
    >
      <ExternalLink className="h-4 w-4" aria-hidden /> {x.key}
    </Link>
  );
  const working = (work ?? []) as Task[];
  const statRows = [...stats.entries()].filter(([, s]) => s.approved > 0 || s.open > 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Megaphone className="h-6 w-6 text-brand" aria-hidden /> {tm.title}
        </h1>
        <p className="text-sm text-neutral-600">{tm.intro}</p>
      </header>
      {tabs("team")}
      {ok && <Alert kind="success">{tm.saved.replace("{key}", ok)}</Alert>}
      {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}

      {/* Freigaben */}
      <section id="freigaben" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {tm.approvals} <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-sm text-white">{approvals.length}</span>
          </h2>
          {viewer.isAdmin && (
            <Link href={all ? "/marketing?tab=team" : "/marketing?tab=team&alle=1"} className="text-sm text-brand hover:underline">
              {all ? tm.onlyMine : tm.showAll}
            </Link>
          )}
        </div>
        {approvals.length === 0 && <p className="card p-4 text-sm text-neutral-600">{tm.noApprovals}</p>}
        {approvals.map((x) => {
          const v = latest.get(x.id);
          return (
            <article key={x.id} id={`t-${x.key}`} className="card scroll-mt-20 space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{titel(x)}</p>
                </div>
                {ticketLink(x)}
              </div>
              {v?.check_result && (
                <details className={`rounded-lg px-3 py-2 text-sm ${v.check_result === "frei" ? "bg-green-50 text-green-900" : "bg-amber-50 text-amber-900"}`}>
                  <summary className="flex cursor-pointer items-center gap-1.5 font-medium">
                    {v.check_result === "frei" ? <ShieldCheck className="h-4 w-4" aria-hidden /> : <ShieldAlert className="h-4 w-4" aria-hidden />}
                    {ai(x.route_checker)}: {v.check_result === "frei" ? tr.free : tr.notFree}
                  </summary>
                  {v.check_note && <p className="mt-1 whitespace-pre-wrap text-xs">{(en && v.check_note_en) || v.check_note}</p>}
                </details>
              )}
              {/* Anton's ad review (task 9): colour overview instead of the long text (07.12.2026) */}
              {v && x.team_task === 9 && viewer.isAdmin ? (
                <AntonUebersicht ticketId={x.id} ticketKey={x.key} />
              ) : v && x.team_task === 14 && viewer.isAdmin ? (
                <EntscheidungKarte
                  ticketId={x.id}
                  fallback={<FormattedText text={(en && v.body_en) || v.body} className="rounded-lg border border-neutral-200 p-3" />}
                />
              ) : v ? (
                <div className="rounded-lg border border-neutral-200 p-3">
                  <p className="mb-1 text-xs text-neutral-500">
                    {tr.version.replace("{nr}", String(v.nr))} · {v.author_agent ? ai(v.author_agent) : tm.byPerson}
                  </p>
                  <FormattedText text={(en && v.body_en) || v.body} />
                </div>
              ) : null}
              {briefBox(x)}
              <div className="flex flex-wrap items-start gap-2">
                <form action={routeApprove}>
                  {hidden(x)}
                  <button type="submit" className="btn btn-primary px-5 py-2.5 text-base">
                    <Check className="h-5 w-5" aria-hidden /> {tr.approve}
                  </button>
                </form>
                <details className="min-w-0 flex-1">
                  <summary className="btn btn-secondary inline-flex cursor-pointer py-2.5">
                    <Pencil className="h-4 w-4" aria-hidden /> {tr.change}
                  </summary>
                  <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {tr.quick.map((q: string) => (
                        <form key={q} action={routeChange}>
                          {hidden(x)}
                          <input type="hidden" name="quick" value={q} />
                          <button type="submit" className="rounded-full border border-neutral-300 px-3 py-1.5 text-sm hover:border-brand">
                            {q}
                          </button>
                        </form>
                      ))}
                    </div>
                    <form action={routeChange} className="space-y-2">
                      {hidden(x)}
                      <textarea name="request" rows={2} required placeholder={tr.changePh} className="field block w-full" />
                      <GermanHint />
                      <button type="submit" className="btn btn-secondary">
                        <Send className="h-4 w-4" aria-hidden /> {tr.sendBack}
                      </button>
                    </form>
                  </div>
                </details>
              </div>
            </article>
          );
        })}
      </section>

      {/* Bei mir umzusetzen */}
      {(impl ?? []).length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold">
            <Wrench className="h-4 w-4 text-brand" aria-hidden /> {tm.implement}
          </h2>
          <ul className="divide-y divide-neutral-100">
            {(impl as Task[]).map((x) => (
              <li key={x.id} id={`t-${x.key}`} className="flex scroll-mt-20 flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <Link href={`/tickets/${x.key}`} className="min-w-0 hover:underline">
                  <b>{titel(x)}</b>
                </Link>
                <form action={routeDone}>
                  {hidden(x)}
                  <button type="submit" className="btn btn-primary py-1.5 text-sm">
                    <Check className="h-4 w-4" aria-hidden /> {tr.done}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Wartet auf meine Antwort – Karten wie bei den Freigaben, Antwort direkt hier */}
      <section id="antworten" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <CircleHelp className="h-5 w-5 text-amber-700" aria-hidden /> {tm.waiting}
          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-sm text-white">{waits.length}</span>
        </h2>
        {waits.length === 0 && <p className="card p-4 text-sm text-neutral-600">{tm.noWaiting}</p>}
        {waits.map((x) => {
          const v = latest.get(x.id);
          const writeSelf = !x.route_writer && x.route_step === "ki"; // Aufgabe ohne KI-Schreiber: Mensch schreibt die neue Fassung
          return (
            <article key={x.id} id={`t-${x.key}`} className="card scroll-mt-20 space-y-3 border-amber-300 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{titel(x)}</p>
                </div>
                {ticketLink(x)}
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                <p className="flex items-center gap-1.5 font-medium">
                  <CircleHelp className="h-4 w-4" aria-hidden /> {x.route_waiting ? tr.waiting[x.route_waiting] : tm.waiting}
                </p>
                {x.route_question && <p className="mt-1 whitespace-pre-wrap">{x.route_question}</p>}
              </div>
              {v && (
                <details className="rounded-lg border border-neutral-200 p-3" open={writeSelf}>
                  <summary className="cursor-pointer text-xs text-neutral-500">
                    {tm.lastVersion}: {tr.version.replace("{nr}", String(v.nr))} · {v.author_agent ? ai(v.author_agent) : tm.byPerson}
                  </summary>
                  {!writeSelf && <p className="mt-2 whitespace-pre-wrap text-sm">{v.body}</p>}
                </details>
              )}
              {briefBox(x)}
              {writeSelf ? (
                <form action={routeSubmit} className="space-y-2">
                  {hidden(x, "antworten")}
                  <textarea name="text" rows={6} required defaultValue={v?.body ?? ""} className="field block w-full" />
                  <GermanHint />
                  <button type="submit" className="btn btn-primary px-5 py-2.5 text-base">
                    <Send className="h-5 w-5" aria-hidden /> {tr.submitVersion}
                  </button>
                </form>
              ) : (
                <form action={routeAnswer} className="space-y-2">
                  {hidden(x, "antworten")}
                  <textarea
                    name="answer"
                    rows={3}
                    required={x.route_waiting === "angabe"}
                    placeholder={x.route_waiting === "wissen" ? tr.knowledgeHint : tr.answerPh}
                    className="field block w-full"
                  />
                  <GermanHint />
                  <button type="submit" className="btn btn-primary px-5 py-2.5 text-base">
                    <Send className="h-5 w-5" aria-hidden /> {x.route_waiting === "wissen" ? tr.continue : tr.answer}
                  </button>
                </form>
              )}
            </article>
          );
        })}
      </section>

      {/* KI-Team arbeitet */}
      <section className="card p-4">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <Bot className="h-4 w-4 text-violet-700" aria-hidden /> {tm.working}
        </h2>
        {working.length === 0 ? (
          <p className="text-sm text-neutral-500">{tm.nothingRunning}</p>
        ) : (
          <>
            <RouteAutoRefresh label={tm.workingLive.replace("{n}", String(working.length))} />
            <ul className="mt-2 divide-y divide-neutral-100">
              {working.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <Link href={`/tickets/${x.key}`} className="hover:underline">
                    <b>{titel(x)}</b>
                  </Link>
                  <span className="text-xs text-violet-800">
                    {tr.steps[x.route_step]} · {ai(x.route_step === "ki" ? x.route_writer : x.route_checker)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* Zuletzt erledigt + Quote */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-4">
          <h2 className="mb-2 font-semibold">{tm.recentlyDone}</h2>
          {(done ?? []).length === 0 ? (
            <p className="text-sm text-neutral-500">{tm.nothingDone}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {(done as Task[]).map((x) => (
                <li key={x.id}>
                  <Link href={`/tickets/${x.key}`} className="hover:underline">
                    {titel(x)}
                  </Link>
                  <span className="block text-xs text-neutral-500">
                    {fmt(x.updated_at)} · {x.route_first_pass ? tr.firstPassYes : tr.firstPassNo}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card p-4">
          <h2 className="mb-1 font-semibold">{tm.rate}</h2>
          <p className="mb-2 text-xs text-neutral-500">{tm.rateHint}</p>
          {statRows.length === 0 ? (
            <p className="text-sm text-neutral-500">{tm.noRate}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {statRows.map(([nr, s]) => (
                <li key={nr} className="flex justify-between gap-2">
                  <span>{taskName(nr)}</span>
                  <span className="tabular-nums text-neutral-700">
                    {s.approved ? `${Math.round((100 * s.first_pass) / s.approved)} % (${s.first_pass}/${s.approved})` : "–"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
