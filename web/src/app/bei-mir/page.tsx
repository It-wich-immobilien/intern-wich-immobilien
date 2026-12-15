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
import { Inbox } from "lucide-react";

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
  const withMe = all.filter((q) => questionWith(q) === me);
  const other = all.filter((q) => q.status !== "erledigt" && questionWith(q) !== me);
  const done = all.filter((q) => q.status === "erledigt").reverse().slice(0, 10);
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const back = "/bei-mir";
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
