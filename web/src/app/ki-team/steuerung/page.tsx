// /ki-team/steuerung – WICH-7.4: das KI-Team ein- und ausschalten, Monatsbudget, Kosten und letzte Läufe.
// Nur Admins mit Authenticator. Gearbeitet wird vom Python-Dienst deploy/ki_team_dienst.py (jede Minute) –
// er bekommt nur Arbeit, wenn das Team UND der Assistent eingeschaltet sind und das Budget nicht erreicht ist.
// Daten: ki_control_get (0053). Kosten kommen echt von OpenRouter (US-Dollar), umgerechnet in Euro.
import Link from "next/link";
import { ToggleSwitch } from "@/components/ui/motion/ToggleSwitch";
import { redirect } from "next/navigation";
import { ArrowLeft, Power, Wallet } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { agentLabel } from "@/lib/ai/agents";
import { agentName } from "@/lib/ki-team/route";
import { Alert } from "@/components/ui/Alert";
import { setAssistantForm, setTeamForm } from "@/lib/ki-team/controlActions";

type Control = {
  team: { enabled: boolean; budget_eur: number; usd_to_eur: number; updated_at: string };
  assistants: { agent: string; enabled: boolean; updated_at: string }[];
  budget: { spent_usd: number; spent_eur: number; budget_eur: number; exceeded: boolean };
  by_agent: { agent: string; runs: number; cost_usd: number; errors: number }[];
  runs: { id: number; agent: string; ticket_key: string | null; step: string | null; model: string | null; tokens_in: number | null; tokens_out: number | null; cost_usd: number; duration_ms: number | null; outcome: string; error: string | null; created_at: string }[];
};

export default async function KiControlPage({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const { t, locale } = await getMessages();
  const tc = t.kiControl;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { fehler } = await searchParams;
  if (!(viewer.isAdmin && viewer.viewAdmin)) {
    return <p className="card mx-auto max-w-3xl p-4 text-sm text-neutral-600">{t.agents.logAdminOnly}</p>;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_control_get");
  if (error || !data) return <Alert kind="error">{tc.loadError}</Alert>;
  const c = data as Control;
  const eur = (usd: number) => (Number(usd) * Number(c.team.usd_to_eur)).toLocaleString(locale === "en" ? "en-GB" : "de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const fmt = (s: string) => new Date(s).toLocaleString(locale === "en" ? "en-GB" : "de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });
  const pct = c.budget.budget_eur > 0 ? Math.min(100, Math.round((100 * Number(c.budget.spent_eur)) / Number(c.budget.budget_eur))) : 100;
  const name = (id: string) => agentLabel({ name: agentName(id) ?? id });
  const stats = new Map(c.by_agent.map((x) => [x.agent, x]));
  const outcome = (o: string) => (o in t.route.messages ? t.route.messages[o as keyof typeof t.route.messages] : o.startsWith("fertig") ? o.replace("fertig", t.route.messages.fertig) : o === "fehler" ? tc.error : o);

  const Switch = ({ on, action, hidden }: { on: boolean; action: (f: FormData) => Promise<void>; hidden?: Record<string, string> }) => (
    <form action={action}>
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="enabled" value={on ? "0" : "1"} />
      {/* WICH-29: switch instead of a button (animation 1) */}
      <ToggleSwitch on={on} label={on ? tc.switchOff : tc.switchOn} />
    </form>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/ki-team" className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-neutral-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {t.agents.title}
      </Link>
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Power className="h-6 w-6 text-brand" aria-hidden /> {tc.title}
        </h1>
        <p className="text-sm text-neutral-600">{tc.intro}</p>
      </header>
      {fehler && <Alert kind="error">{tc.saveError}</Alert>}

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-semibold">{tc.team}</h2>
          <p className={`text-sm ${c.team.enabled ? "text-green-700" : "text-neutral-600"}`}>{c.team.enabled ? tc.teamOn : tc.teamOff}</p>
        </div>
        <Switch on={c.team.enabled} action={setTeamForm} />
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Wallet className="h-4 w-4 text-brand" aria-hidden /> {tc.budget}
        </h2>
        <p className="text-sm">
          {tc.spent.replace("{spent}", eur(c.budget.spent_usd)).replace("{budget}", Number(c.budget.budget_eur).toLocaleString(locale === "en" ? "en-GB" : "de-DE", { style: "currency", currency: "EUR" }))}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-neutral-100" aria-hidden>
          <div className={`h-full ${c.budget.exceeded ? "bg-red-600" : pct > 80 ? "bg-amber-500" : "bg-green-600"}`} style={{ width: `${pct}%` }} />
        </div>
        {c.budget.exceeded && <p className="text-sm font-medium text-red-700">{tc.exceeded}</p>}
        <form action={setTeamForm} className="flex flex-wrap items-end gap-2 text-sm">
          <label className="space-y-1">
            <span className="block text-xs text-neutral-500">{tc.budgetLabel}</span>
            <input name="budget" type="number" min="0" step="1" defaultValue={Number(c.team.budget_eur)} className="field w-32 py-1.5" />
          </label>
          <button type="submit" className="btn btn-secondary py-1.5">
            {tc.save}
          </button>
        </form>
        <p className="text-xs text-neutral-500">{tc.budgetHint.replace("{rate}", String(c.team.usd_to_eur))}</p>
      </section>

      <section className="card p-4">
        <h2 className="mb-2 font-semibold">{tc.assistants}</h2>
        <ul className="divide-y divide-neutral-100">
          {c.assistants.map((a) => {
            const s = stats.get(a.agent);
            return (
              <li key={a.agent} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <Link href={`/ki-team/marketing/${a.agent}`} className="font-medium hover:underline">
                    {name(a.agent)}
                  </Link>
                  <span className={`ml-2 text-xs ${a.enabled ? "text-green-700" : "text-neutral-500"}`}>{a.enabled ? tc.on : tc.off}</span>
                  <p className="text-xs text-neutral-500">
                    {tc.month.replace("{runs}", String(s?.runs ?? 0)).replace("{cost}", eur(s?.cost_usd ?? 0)).replace("{errors}", String(s?.errors ?? 0))}
                  </p>
                </div>
                <Switch on={a.enabled} action={setAssistantForm} hidden={{ agent: a.agent }} />
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card p-4">
        <h2 className="mb-2 font-semibold">{tc.runs}</h2>
        {c.runs.length === 0 ? (
          <p className="text-sm text-neutral-500">{tc.noRuns}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-neutral-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">{tc.col.time}</th>
                  <th className="py-1 pr-3 font-medium">{tc.col.assistant}</th>
                  <th className="py-1 pr-3 font-medium">{tc.col.ticket}</th>
                  <th className="py-1 pr-3 font-medium">{tc.col.result}</th>
                  <th className="py-1 pr-3 text-right font-medium">{tc.col.tokens}</th>
                  <th className="py-1 text-right font-medium">{tc.col.cost}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {c.runs.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="whitespace-nowrap py-1.5 pr-3 text-neutral-500">{fmt(r.created_at)}</td>
                    <td className="whitespace-nowrap py-1.5 pr-3">{name(r.agent)}</td>
                    <td className="py-1.5 pr-3">
                      {r.ticket_key ? (
                        <Link href={`/tickets/${r.ticket_key}`} className="font-mono text-brand hover:underline">
                          {r.ticket_key}
                        </Link>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="py-1.5 pr-3">
                      <span className={r.outcome === "fehler" ? "text-red-700" : ""}>{outcome(r.outcome)}</span>
                      {r.error && <span className="block max-w-xs truncate text-xs text-red-700" title={r.error}>{r.error}</span>}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3 text-right tabular-nums text-neutral-600">
                      {(r.tokens_in ?? 0).toLocaleString()} / {(r.tokens_out ?? 0).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap py-1.5 text-right tabular-nums">{eur(r.cost_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
