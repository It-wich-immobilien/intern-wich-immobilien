// /bei-mir – "Bei mir" (WICH-26.1, first part): everything between management and IT & KI that is with me right now.
// Rule Z1: every open question is with exactly one side (calculated, see components/questions/types.ts).
// Rule Z5: oldest first. Phone notifications are switched on here.
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { Alert } from "@/components/ui/Alert";
import { PushToggle } from "@/components/questions/PushToggle";
import { QuestionCard } from "@/components/questions/QuestionCard";
import { Q_SELECT, questionWith, type Question } from "@/components/questions/types";
import { setLimits, setRule } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";
import { PendingButton } from "@/components/questions/PendingButton";
import { Inbox, Scale } from "lucide-react";

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ frageFehler?: string; gesendet?: string }> }) {
  const { t, locale } = await getMessages();
  const tq = t.questions;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { frageFehler: fehler, gesendet } = await searchParams;
  const me = viewer.id;
  const supabase = await createClient();
  const since = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from("ticket_questions")
    .select(Q_SELECT)
    .or(`asked_by.eq.${me},asked_to.eq.${me}`)
    .or(`status.neq.erledigt,updated_at.gte.${since}`)
    .order("with_since", { ascending: true })
    .limit(200);
  if (error) console.error("[bei-mir]", error.message);
  const all = (data ?? []) as unknown as Question[];
  // rule Z5: questions before infos, the oldest first
  const withMe = all.filter((q) => questionWith(q) === me).sort((a, b) => Number(a.kind === "info") - Number(b.kind === "info"));
  const other = all.filter((q) => q.status !== "erledigt" && questionWith(q) !== me);
  const done = all.filter((q) => q.status === "erledigt").reverse().slice(0, 10);
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const back = "/bei-mir";
  const isManagement = viewer.roles.includes("management");
  const partner = isManagement || viewer.viewAdmin;
  type Limits = { single_limit: number; month_limit: number };
  type Rule = { id: string; text: string; active: boolean; created_at: string };
  let lim: Limits | null = null;
  let rules: Rule[] = [];
  let monthSum: number | null = null;
  if (partner) {
    const [l, r, m] = await Promise.all([
      supabase.from("ticket_settings").select("single_limit, month_limit").eq("id", 1).maybeSingle(),
      supabase.from("ticket_rules").select("id, text, active, created_at").order("created_at"),
      isManagement ? Promise.resolve(null) : supabase.rpc("purchases_month_total", { p_user: me }),
    ]);
    lim = (l.data as Limits | null) ?? null;
    rules = (r.data ?? []) as Rule[];
    monthSum = m && !m.error && m.data !== null ? Number(m.data) : null;
  }
  const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  const tr = tq.rules;
  const errorText = fehler ? (tq.errors as Record<string, string>)[fehler] ?? tq.errors.generic : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Inbox className="h-6 w-6 text-brand" aria-hidden /> {tq.title}
          {withMe.length > 0 && <span className="rounded-full bg-brand px-2.5 py-0.5 text-sm font-semibold text-white">{withMe.length}</span>}
        </h1>
        <p className="mt-1 text-neutral-600">{tq.intro}</p>
      </div>

      {errorText && <Alert kind="error">{errorText}</Alert>}
      {gesendet && !errorText && <Alert kind="success">{tq.sent}</Alert>}

      <PushToggle t={tq.push} />

      {withMe.length === 0 ? (
        <p className="card p-6 text-neutral-600">{tq.empty}</p>
      ) : (
        <div className="space-y-4">
          {withMe.map((q) => (
            <QuestionCard key={q.id} q={q} me={me} back={`${back}#f-${q.id}`} t={tq} fmt={fmt} />
          ))}
        </div>
      )}

      {other.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer font-semibold text-neutral-700 hover:text-brand">{tq.otherSide.replace("{n}", String(other.length))}</summary>
          <div className="mt-3 space-y-3">
            {other.map((q) => (
              <QuestionCard key={q.id} q={q} me={me} back={`${back}#f-${q.id}`} t={tq} fmt={fmt} />
            ))}
          </div>
        </details>
      )}

      {partner && lim && (
        <details id="regeln" className="scroll-mt-24">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold text-neutral-700 hover:text-brand">
            <Scale className="h-4 w-4" aria-hidden /> {tr.title}
          </summary>
          <div className="mt-3 space-y-4">
            <section className="card space-y-3 p-4">
              <h2 className="font-semibold">{tr.limits}</h2>
              {monthSum !== null && (
                <p className="text-sm text-neutral-600">
                  {tr.monthNow
                    .replace("{month}", new Date().toLocaleString("de-DE", { month: "long", timeZone: "Europe/Berlin" }))
                    .replace("{sum}", eur(Number(monthSum)))
                    .replace("{limit}", eur(Number(lim.month_limit)))}
                </p>
              )}
              {isManagement ? (
                <form action={setLimits} className="flex flex-wrap items-end gap-3">
                  <label className="text-sm font-medium">
                    {tr.single}
                    <input name="single" required inputMode="decimal" defaultValue={String(lim.single_limit).replace(".", ",")} className="field mt-1 block w-32" />
                  </label>
                  <label className="text-sm font-medium">
                    {tr.month}
                    <input name="month" required inputMode="decimal" defaultValue={String(lim.month_limit).replace(".", ",")} className="field mt-1 block w-32" />
                  </label>
                  <PendingButton>{tr.save}</PendingButton>
                </form>
              ) : (
                <p className="text-sm">
                  {tr.single}: <b>{eur(Number(lim.single_limit))}</b> · {tr.month}: <b>{eur(Number(lim.month_limit))}</b>
                  <span className="block text-xs text-neutral-500">{tr.onlyManagement}</span>
                </p>
              )}
            </section>
            <section className="card space-y-3 p-4">
              <h2 className="font-semibold">{tr.list}</h2>
              <p className="text-xs text-neutral-500">{tr.intro}</p>
              {rules.length === 0 ? (
                <p className="text-sm text-neutral-600">{tr.none}</p>
              ) : (
                <ul className="space-y-3">
                  {rules.map((r) =>
                    isManagement ? (
                      <li key={r.id}>
                        <form action={setRule} className="space-y-2">
                          <input type="hidden" name="id" value={r.id} />
                          <textarea name="text" rows={2} required defaultValue={r.text} className="field block w-full" />
                          <GermanHint />
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="flex items-center gap-2 text-sm">
                              <input type="checkbox" name="active" defaultChecked={r.active} /> {tr.activeLabel}
                            </label>
                            <PendingButton className="btn btn-secondary px-3 py-1.5 text-sm">{tr.save}</PendingButton>
                          </div>
                        </form>
                      </li>
                    ) : (
                      <li key={r.id} className={`text-sm ${r.active ? "" : "text-neutral-400 line-through"}`}>
                        {r.text} <span className="text-xs text-neutral-500">({r.active ? tr.on : tr.off})</span>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </section>
          </div>
        </details>
      )}

      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-neutral-700 hover:text-brand">{tq.done}</summary>
          <div className="mt-3 space-y-3">
            {done.map((q) => (
              <QuestionCard key={q.id} q={q} me={me} back={`${back}#f-${q.id}`} t={tq} fmt={fmt} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
