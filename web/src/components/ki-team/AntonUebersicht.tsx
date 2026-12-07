// Short colour overview of Anton's newest ad review – for the approval card on /marketing ("KI bei der Arbeit").
// Counts (green / yellow / red) and one line per ad with its verdict; pictures and feedback are in the ticket.
// Admins only (ki_punkte_get checks); returns null otherwise, then the page shows the plain text as before.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";

type Punkt = { id: string; version_nr: number; ref: string; titel: string | null; urteil: string | null; bewertung: string | null };

const TONE: Record<string, "gruen" | "gelb" | "rot"> = {
  laufen_lassen: "gruen", mehr_budget: "gruen", einschalten: "gruen", aendern: "gelb", zu_frueh: "gelb", ersetzen: "rot",
};
const DOT = { gruen: "bg-green-600", gelb: "bg-amber-500", rot: "bg-red-600" } as const;
const PILL = {
  gruen: "bg-green-100 text-green-900 dark:bg-green-950/50 dark:text-green-200",
  gelb: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  rot: "bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-200",
} as const;

export async function AntonUebersicht({ ticketId, ticketKey }: { ticketId: string; ticketKey: string }) {
  const { t } = await getMessages();
  const ta = t.anton;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_punkte_get", { p_ticket: ticketId });
  if (error || !data || (data as Punkt[]).length === 0) return null;
  const all = data as Punkt[];
  const newest = Math.max(...all.map((p) => p.version_nr));
  const punkte = all.filter((p) => p.version_nr === newest).sort((a, b) => Number(a.ref.slice(1)) - Number(b.ref.slice(1)));
  const count = { gruen: 0, gelb: 0, rot: 0 };
  for (const p of punkte) count[TONE[p.urteil ?? ""] ?? "gelb"]++;
  const done = punkte.filter((p) => p.bewertung).length;

  return (
    <div className="space-y-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <b>{ta.versionTitle.replace("{nr}", String(newest))}</b>
        {(["gruen", "gelb", "rot"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${DOT[k]}`} aria-hidden /> {count[k]} {ta.short[k]}
          </span>
        ))}
        <span className="text-xs text-neutral-500">{ta.feedbackProgress.replace("{done}", String(done)).replace("{all}", String(punkte.length))}</span>
      </div>
      <ul className="divide-y divide-neutral-100 text-sm dark:divide-neutral-800">
        {punkte.map((p) => {
          const tone = TONE[p.urteil ?? ""] ?? "gelb";
          return (
            <li key={p.id} className="flex items-center justify-between gap-3 py-1.5">
              <span className="flex min-w-0 items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />
                <span className="truncate">{p.ref} – {p.titel}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${PILL[tone]}`}>
                {ta.verdicts[p.urteil as keyof typeof ta.verdicts] ?? p.urteil}
              </span>
            </li>
          );
        })}
      </ul>
      <Link href={`/tickets/${ticketKey}#anton-punkte`} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
        {ta.openCards} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}
