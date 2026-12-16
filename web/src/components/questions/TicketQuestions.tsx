// "Fragen zu diesem Ticket" on the ticket page (WICH-26.1): every question between management and IT & KI
// belongs to a ticket. Shows the questions of this ticket and – for management and IT & KI – the form to ask one.
import Link from "next/link";
import type { Messages } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/shell/viewer";
import { bookPurchase, reportPurchase } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";
import { AskForm } from "./AskForm";
import { PendingButton } from "./PendingButton";
import { Alert } from "@/components/ui/Alert";
import { QuestionCard } from "./QuestionCard";
import { Q_SELECT, type Purchase, type Question } from "./types";
import { CheckCircle2, Euro, MessageCircleQuestion, ShoppingCart } from "lucide-react";

export async function TicketQuestions({
  ticketId, ticketKey, viewer, t, locale, notice, error,
}: { ticketId: string; ticketKey: string; viewer: Viewer; t: Messages["questions"]; locale: string; notice?: string | null; error?: string }) {
  const partner = viewer.viewAdmin || viewer.roles.includes("management");
  const supabase = await createClient();
  const [{ data }, { data: people }, { data: buys }] = await Promise.all([
    supabase.from("ticket_questions").select(Q_SELECT).eq("ticket_id", ticketId).order("created_at"),
    partner ? supabase.rpc("question_partners") : Promise.resolve({ data: [] }),
    partner ? supabase.from("it_purchases").select("*").eq("ticket_id", ticketId).order("created_at") : Promise.resolve({ data: [] }),
  ]);
  const list = (data ?? []) as unknown as Question[];
  const purchases = (buys ?? []) as Purchase[];
  const others = ((people ?? []) as { id: string; name: string; management: boolean }[]).filter((p) => p.id !== viewer.id);
  // purchases go to management only (G1–G3)
  const managers = others.filter((p) => p.management);
  if (!partner && list.length === 0) return null;
  const tb = t.ticketBox;
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const back = `/tickets/${ticketKey}#fragen`;
  const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  let limits = { single: 50, month: 200 };
  if (partner) {
    const { data: lim } = await supabase.from("ticket_settings").select("single_limit, month_limit").eq("id", 1).maybeSingle();
    if (lim) limits = { single: Number(lim.single_limit), month: Number(lim.month_limit) };
  }
  const errorText = error ? (t.errors as Record<string, string>)[error] : null;

  return (
    <section id="fragen" className="card scroll-mt-24 space-y-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <MessageCircleQuestion className="h-5 w-5 text-brand" aria-hidden /> {tb.title}
        </h2>
        {partner && (
          <span className="flex flex-wrap gap-3 text-sm">
            <Link href={`/bei-mir/neu?ticket=${ticketKey}`} className="font-semibold text-brand hover:underline">
              {tb.withOlivia}
            </Link>
            <Link href="/bei-mir" className="text-brand hover:underline">
              {tb.openInbox}
            </Link>
          </span>
        )}
      </div>
      {notice && <Alert kind="success">{notice}</Alert>}
      {errorText && <Alert kind="error">{errorText}</Alert>}

      {list.length === 0 ? (
        <p className="text-sm text-neutral-600">{tb.none}</p>
      ) : (
        <div className="space-y-3">
          {list.map((q) => (
            <QuestionCard key={q.id} q={q} me={viewer.id} back={back} t={t} fmt={fmt} showTicket={false} />
          ))}
        </div>
      )}

      {purchases.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-700">
            <Euro className="h-4 w-4" aria-hidden /> {tb.purchases}
          </h3>
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-700">
            {purchases.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="font-medium">{p.what}</span>
                <span>{eur(p.amount)}{p.recurring ? ` · ${tb.recurringShort}` : ""}</span>
                <span className="text-neutral-500">{p.decided === "selbst" ? tb.decidedSelf : tb.decidedAsked}</span>
                <span className="ml-auto rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium dark:bg-neutral-800">
                  {tb.purchaseStatus[p.status]}{p.ends_on ? ` · ${new Date(p.ends_on).toLocaleDateString("de-DE")}` : p.booked_at ? ` · ${fmt(p.booked_at)}` : ""}
                </span>
                {p.status === "genehmigt" && p.created_by === viewer.id && (
                  <form action={bookPurchase}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="back" value={back} />
                    <PendingButton className="btn btn-secondary px-3 py-1.5 text-sm">
                      <CheckCircle2 className="h-4 w-4" aria-hidden /> {tb.booked}
                    </PendingButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {partner && others.length > 0 && (
        <details className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-700" open={list.length === 0 && !!error}>
          <summary className="cursor-pointer font-semibold text-brand">{tb.ask}</summary>
          <AskForm ticketId={ticketId} ticketKey={ticketKey} back={back} people={others} t={tb} />
        </details>
      )}

      {viewer.viewAdmin && managers.length > 0 && (
        <details className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold text-brand">
            <ShoppingCart className="h-4 w-4" aria-hidden /> {tb.buy}
          </summary>
          <form action={reportPurchase} className="mt-3 space-y-3">
            <input type="hidden" name="ticket" value={ticketId} />
            <input type="hidden" name="key" value={ticketKey} />
            <input type="hidden" name="back" value={back} />
            <p className="text-sm text-neutral-600">{tb.buyRule.replace("{single}", eur(limits.single)).replace("{month}", eur(limits.month))}</p>
            <label className="block text-sm font-medium">
              {tb.to}
              <select name="to" required className="field mt-1 block w-full" defaultValue={managers.length === 1 ? managers[0].id : ""}>
                {managers.length > 1 && <option value="">–</option>}
                {managers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
              <label className="block text-sm font-medium">
                {tb.buyWhat}
                <input name="what" required maxLength={200} className="field mt-1 block w-full" />
              </label>
              <label className="block text-sm font-medium">
                {tb.buyAmount}
                <input name="amount" required inputMode="decimal" pattern="[0-9.,]+" placeholder="49,90" className="field mt-1 block w-full" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="recurring" /> {tb.buyRecurring}
            </label>
            <label className="block text-sm font-medium">
              {tb.buyWhy}
              <input name="why" maxLength={500} className="field mt-1 block w-full" />
            </label>
            <GermanHint />
            <PendingButton className="btn btn-primary px-5 py-2.5">
              <ShoppingCart className="h-5 w-5" aria-hidden /> {tb.buySubmit}
            </PendingButton>
          </form>
        </details>
      )}
    </section>
  );
}
