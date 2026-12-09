// Marketing "Plan" (WICH-7.8) after Niclas's Fassung 6, module "Plan": › Woche and › Wo es hängt.
// Woche: open marketing work by due date, Monday to Friday; "only mine" or "all"; move a day with ‹ ›, put undated
//   work on a day, take the date away. Fixed dates: Monday Anton's ad review (runs 06:40 by itself) and Niclas's
//   proposal to approve in one go at 9:00 and 15:00.
// Wo es hängt: who the open work is waiting for (per person, per AI assistant), how many, since when; the 6 that wait
//   longest. Data: lib/marketing/plan.ts (real tickets, migration 0082). "Jahr" follows when Niclas sends the occasions.
import type { ReactNode } from "react";
import Link from "next/link";
import { Bot, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Clock, Hourglass, UserRound, X } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { Alert } from "@/components/ui/Alert";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { agentLabel } from "@/lib/ai/agents";
import { heuteDatum } from "@/lib/marketing/heute";
import { addTage, ladePlan, montag, stunden, type PlanEintrag, type Schritt } from "@/lib/marketing/plan";
import { planTag } from "@/lib/marketing/planActions";

const STEP_TAG: Record<Schritt, string> = {
  ki: "bg-violet-100 text-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  pruefung: "bg-violet-100 text-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  freigabe: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  antwort: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  umsetzen: "bg-green-100 text-green-900 dark:bg-green-950/50 dark:text-green-200",
  aufgabe: "bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
};
const AMP: Record<"gruen" | "gelb" | "rot", string> = {
  gruen: "bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300",
  gelb: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  rot: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
};

export async function PlanSection({ sicht, wer, w, viewerId }: { sicht: "woche" | "haengt"; wer: "meine" | "alle"; w: number; viewerId: string }) {
  const { t, locale } = await getMessages();
  const tp = t.marketing_plan;
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const plan = await ladePlan({ t, locale });
  const jetzt = Date.now();

  const wer2 = (e: PlanEintrag) => (e.wartetAuf.art === "ki" ? agentLabel({ name: plan.agenten[e.wartetAuf.id]?.name ?? e.wartetAuf.id }) : plan.namen[e.wartetAuf.id] ?? tp.nobody);
  const mine = (e: PlanEintrag) => e.wartetAuf.art === "person" && e.wartetAuf.id === viewerId;
  const dauer = (h: number) =>
    h < 1 ? tp.dur.lt1h : h < 24 ? tp.dur.hours.replace("{n}", String(Math.floor(h))) : Math.floor(h / 24) === 1 ? tp.dur.day1 : tp.dur.days.replace("{n}", String(Math.floor(h / 24)));
  const tag = (s: Schritt) => <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STEP_TAG[s]}`}>{tp.steps[s]}</span>;

  const subnav = (
    <nav className="flex flex-wrap gap-2 text-sm" aria-label={tp.title}>
      {(
        [
          ["woche", CalendarDays, tp.week],
          ["haengt", Hourglass, tp.stuck],
        ] as const
      ).map(([k, Icon, label]) => (
        <Link
          key={k}
          href={`/marketing?tab=plan&sicht=${k}`}
          aria-current={sicht === k ? "page" : undefined}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${sicht === k ? "border-brand bg-brand text-white" : "border-neutral-300 hover:border-brand"}`}
        >
          <Icon className="h-4 w-4" aria-hidden /> {label}
        </Link>
      ))}
      <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-neutral-300 px-3 py-1 text-neutral-500" title={tp.yearLater}>
        <CalendarClock className="h-4 w-4" aria-hidden /> {tp.year}
      </span>
    </nav>
  );

  // ---------------- Woche ----------------
  if (sicht === "woche") {
    const heute = heuteDatum();
    const mo = montag(heute, w);
    const tage = [0, 1, 2, 3, 4].map((i) => addTage(mo, i));
    const fr = tage[4];
    const liste = plan.eintraege.filter((e) => wer === "alle" || mine(e));
    const beiMir = plan.eintraege.filter(mine).length;
    const beiKi = plan.eintraege.filter((e) => e.wartetAuf.art === "ki").length;
    const beiAnderen = plan.eintraege.length - beiMir - beiKi;
    const ueberfaellig = w === 0 ? liste.filter((e) => e.faellig && e.faellig < mo) : [];
    const ohne = liste.filter((e) => !e.faellig).sort((a, b) => a.seit.localeCompare(b.seit));
    const dayName = (iso: string, style: "long" | "short") => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { weekday: style, timeZone: "UTC" });
    const dayDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "numeric", timeZone: "UTC" });
    const hidden = (
      <>
        <input type="hidden" name="w" value={w} />
        <input type="hidden" name="wer" value={wer} />
      </>
    );
    const dayForm = (e: PlanEintrag, due: string, label: ReactNode, aria: string, disabled = false) => (
      <form action={planTag}>
        <input type="hidden" name="id" value={e.id} />
        <input type="hidden" name="due" value={due} />
        {hidden}
        <button
          disabled={disabled}
          aria-label={aria}
          title={aria}
          className="rounded border border-neutral-200 px-1.5 py-0.5 text-xs hover:border-brand disabled:opacity-30 dark:border-neutral-700"
        >
          {label}
        </button>
      </form>
    );
    const link = (k: string, label: ReactNode, active = false) => (
      <Link
        href={`/marketing?tab=plan&sicht=woche${k}`}
        className={`rounded-full border px-3 py-1 text-sm ${active ? "border-brand bg-brand text-white" : "border-neutral-300 hover:border-brand"}`}
      >
        {label}
      </Link>
    );
    const wq = w !== 0 ? `&w=${w}` : "";
    const fixed = (i: number) => [
      ...(i === 0 ? [{ uhr: "06:40", text: tp.fixed.anton }] : []),
      { uhr: "9:00", text: tp.fixed.approvals },
      { uhr: "15:00", text: tp.fixed.approvals },
    ];

    return (
      <div id="woche" className="scroll-mt-20 space-y-4">
        {subnav}
        {plan.fehler && <Alert kind="error">{t.kennzahlen.loadError} ({plan.fehler})</Alert>}
        <section className="card space-y-3 p-4">
          <p className="font-medium">
            {tp.weekSentence.replace("{mine}", String(beiMir)).replace("{ai}", String(beiKi)).replace("{others}", String(beiAnderen))}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {link(`&wer=meine${wq}`, tp.onlyMine, wer === "meine")}
            {link(`&wer=alle${wq}`, tp.all, wer === "alle")}
            <span className="mx-1 h-5 w-px bg-neutral-200 dark:bg-neutral-700" aria-hidden />
            {link(`&wer=${wer}&w=${w - 1}`, <ChevronLeft className="h-4 w-4" aria-label={tp.prevWeek} />)}
            {link(`&wer=${wer}`, tp.thisWeek, w === 0)}
            {link(`&wer=${wer}&w=${w + 1}`, <ChevronRight className="h-4 w-4" aria-label={tp.nextWeek} />)}
            <span className="text-sm text-neutral-600">{tp.range.replace("{von}", dayDate(mo)).replace("{bis}", dayDate(fr))}</span>
          </div>
        </section>

        {ueberfaellig.length > 0 && (
          <section className="card space-y-2 border-l-4 border-l-red-500 p-4">
            <h3 className="font-semibold text-red-700 dark:text-red-400">{tp.overdue.replace("{n}", String(ueberfaellig.length))}</h3>
            <ul className="space-y-1.5">
              {ueberfaellig.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
                  {tag(e.schritt)}
                  <Link href={e.href} className="min-w-0 flex-1 truncate font-medium hover:underline">{e.titel}</Link>
                  <span className="text-xs text-neutral-500">{tp.dueOn.replace("{d}", dayDate(e.faellig!))} · {wer2(e)}</span>
                  {dayForm(e, heute, tp.toToday, tp.toToday)}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {tage.map((d, i) => {
            // Friday also shows work due on the weekend after it
            const hier = liste.filter((e) => e.faellig === d || (i === 4 && !!e.faellig && e.faellig > d && e.faellig <= addTage(d, 2)));
            const istHeute = d === heute;
            return (
              <section key={d} className={`card space-y-2 p-3 ${istHeute ? "border-2 border-brand/50" : ""}`}>
                <h3 className="flex items-baseline justify-between font-semibold">
                  {dayName(d, "long")} <small className="font-normal text-neutral-500">{istHeute ? tp.today : dayDate(d)}</small>
                </h3>
                {fixed(i).map((f, n) => (
                  <p key={n} className="flex items-start gap-1.5 rounded bg-neutral-50 px-2 py-1 text-xs text-neutral-600 dark:bg-neutral-900">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>
                      <b>{f.uhr}</b> {f.text}
                    </span>
                  </p>
                ))}
                {hier.map((e) => (
                  <div key={e.id} className="space-y-1 rounded-md border border-neutral-200 p-2 dark:border-neutral-800">
                    <Link href={e.href} className="block text-sm font-medium leading-snug hover:underline">{e.titel}</Link>
                    <p className="flex flex-wrap items-center gap-1 text-xs text-neutral-500">
                      {tag(e.schritt)} {wer2(e)}
                    </p>
                    <div className="flex items-center gap-1">
                      {dayForm(e, addTage(d, i === 0 ? -3 : -1), "‹", tp.dayEarlier)}
                      {dayForm(e, addTage(d, i === 4 ? 3 : 1), "›", tp.dayLater)}
                      <span className="flex-1" />
                      {dayForm(e, "", <X className="h-3 w-3" aria-hidden />, tp.removeDate)}
                    </div>
                  </div>
                ))}
                {hier.length === 0 && <p className="text-xs text-neutral-500">{tp.nothingPlanned}</p>}
              </section>
            );
          })}
        </div>

        <section className="space-y-2">
          <h3 className="font-semibold">
            {tp.noDate} <span className="ml-1 rounded-full bg-neutral-200 px-2 py-0.5 text-xs dark:bg-neutral-800">{ohne.length}</span>
          </h3>
          {ohne.length === 0 ? (
            <p className="card flex items-center gap-2 p-3 text-sm text-neutral-600">
              <CircleCheck className="h-4 w-4 text-green-600" aria-hidden /> {wer === "meine" && liste.length === 0 ? tp.nothingMine : tp.allDated}
            </p>
          ) : (
            <>
              <p className="text-xs text-neutral-500">{tp.noDateHint}</p>
              <ul className="card divide-y divide-neutral-100 p-0 dark:divide-neutral-800">
                {ohne.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                    {tag(e.schritt)}
                    <span className="min-w-0 flex-1">
                      <Link href={e.href} className="block truncate font-medium hover:underline">{e.titel}</Link>
                      <small className="text-neutral-500">
                        {wer2(e)} · {tp.waitingFor.replace("{d}", dauer(stunden(e.seit, jetzt)))}
                      </small>
                    </span>
                    <span className="flex items-center gap-1" aria-label={tp.putOnDay}>
                      {tage.map((d) => (
                        <span key={d}>{dayForm(e, d, dayName(d, "short"), `${tp.putOnDay}: ${dayName(d, "long")} ${dayDate(d)}`)}</span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <details className="card p-0">
          <summary className="cursor-pointer list-none p-3 text-sm font-medium">{tp.howBuilt}</summary>
          <p className="border-t border-neutral-200 p-3 text-sm text-neutral-600 dark:border-neutral-800">{tp.howBuiltText}</p>
        </details>
      </div>
    );
  }

  // ---------------- Wo es hängt ----------------
  type Gruppe = { art: "ki" | "person"; id: string; e: PlanEintrag[]; max: number; sum: number };
  const gruppen: Record<string, Gruppe> = {};
  for (const e of plan.eintraege) {
    const k = `${e.wartetAuf.art}:${e.wartetAuf.id}`;
    const g = (gruppen[k] ??= { art: e.wartetAuf.art, id: e.wartetAuf.id, e: [], max: 0, sum: 0 });
    const h = stunden(e.seit, jetzt);
    g.e.push(e);
    g.max = Math.max(g.max, h);
    g.sum += h;
  }
  const alle = Object.values(gruppen).sort((a, b) => b.e.length - a.e.length || b.sum - a.sum);
  const top = alle[0];
  const name = (g: Gruppe) => (g.art === "ki" ? agentLabel({ name: plan.agenten[g.id]?.name ?? g.id }) : plan.namen[g.id] ?? tp.nobody);
  // traffic light (Fassung 6): people red after 3 days, yellow after 2; the AI should take minutes – yellow after 2 h, red after a day
  const amp = (g: Gruppe) => (g.art === "ki" ? (g.max > 24 ? "rot" : g.max > 2 ? "gelb" : "gruen") : g.max > 72 ? "rot" : g.max > 48 ? "gelb" : "gruen");
  const tip = (g: Gruppe) =>
    g.art === "ki"
      ? g.max > 2
        ? tp.tips.aiSlow
        : tp.tips.aiOk
      : g.e.some((e) => e.schritt === "freigabe")
        ? tp.tips.approvals
        : g.e.some((e) => e.schritt === "aufgabe" && !e.faellig)
          ? tp.tips.noDate
          : null;
  const card = (g: Gruppe) => (
    <li key={`${g.art}:${g.id}`} className="card space-y-2 p-4">
      <div className="flex items-center gap-3">
        {g.art === "ki" ? (
          <AgentAvatar agent={{ name: plan.agenten[g.id]?.name ?? g.id, avatar: plan.agenten[g.id]?.avatar ?? null }} size="sm" />
        ) : (
          <UserRound className="h-6 w-6 shrink-0 text-neutral-500" aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          <b className="block">{name(g)}</b>
          <small className="text-neutral-600">
            {(g.art === "ki" ? tp.aiWaiting : tp.waiting).replace("{n}", String(g.e.length)).replace("{d}", dauer(g.max))}
          </small>
        </span>
        <em className={`rounded-full px-2.5 py-0.5 text-sm font-semibold not-italic ${AMP[amp(g)]}`}>{g.e.length}</em>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
        <div className="h-full bg-brand" style={{ width: `${Math.min(100, g.e.length * 20)}%` }} />
      </div>
      {tip(g) && (
        <p className="text-xs text-neutral-600">
          {tip(g)}
          {g.art === "ki" && g.max > 2 && (
            <>
              {" "}
              <Link href="/ki-team/protokoll" className="text-brand hover:underline">{tp.tips.protocol}</Link>
            </>
          )}
        </p>
      )}
      <details>
        <summary className="cursor-pointer text-xs text-brand">{tp.showItems.replace("{n}", String(g.e.length))}</summary>
        <ul className="mt-1 space-y-1">
          {[...g.e]
            .sort((a, b) => a.seit.localeCompare(b.seit))
            .map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-sm">
                {tag(e.schritt)}
                <Link href={e.href} className="min-w-0 flex-1 truncate hover:underline">{e.titel}</Link>
                <span className="shrink-0 text-xs text-neutral-500">{dauer(stunden(e.seit, jetzt))}</span>
              </li>
            ))}
        </ul>
      </details>
    </li>
  );
  const personen = alle.filter((g) => g.art === "person");
  const kis = alle.filter((g) => g.art === "ki");
  const lang = [...plan.eintraege].sort((a, b) => a.seit.localeCompare(b.seit)).slice(0, 6);

  return (
    <div id="haengt" className="scroll-mt-20 space-y-4">
      {subnav}
      {plan.fehler && <Alert kind="error">{t.kennzahlen.loadError} ({plan.fehler})</Alert>}
      {!top ? (
        <p className="card flex items-center gap-2 p-4 text-sm text-neutral-600">
          <CircleCheck className="h-4 w-4 text-green-600" aria-hidden /> {tp.nothingStuck}
        </p>
      ) : (
        <>
          <section className="card p-4">
            <p className="font-medium">
              {tp.stuckSentence
                .replace("{n}", String(top.e.length))
                .replace("{m}", String(plan.eintraege.length))
                .replace("{name}", name(top))
                .replace("{d}", dauer(top.max))}
            </p>
            <p className="mt-1 text-xs text-neutral-500">{tp.stuckNote}</p>
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-2 font-semibold">
              <UserRound className="h-4 w-4" aria-hidden /> {tp.perPerson} <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-xs dark:bg-neutral-800">{personen.length}</span>
            </h3>
            {personen.length ? <ul className="grid gap-3 md:grid-cols-2">{personen.map(card)}</ul> : <p className="text-sm text-neutral-600">{tp.noPerson}</p>}
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-2 font-semibold">
              <Bot className="h-4 w-4" aria-hidden /> {tp.perAi} <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-xs dark:bg-neutral-800">{kis.length}</span>
            </h3>
            {kis.length ? <ul className="grid gap-3 md:grid-cols-2">{kis.map(card)}</ul> : <p className="text-sm text-neutral-600">{tp.noAi}</p>}
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-2 font-semibold">
              <Hourglass className="h-4 w-4" aria-hidden /> {tp.longest}
            </h3>
            <ul className="card divide-y divide-neutral-100 p-0 dark:divide-neutral-800">
              {lang.map((e) => (
                <li key={e.id}>
                  <Link href={e.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-900">
                    {tag(e.schritt)}
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm">{e.titel}</b>
                      <small className="text-neutral-600">{tp.waitsFor.replace("{name}", wer2(e))}</small>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-neutral-600">{dauer(stunden(e.seit, jetzt))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
