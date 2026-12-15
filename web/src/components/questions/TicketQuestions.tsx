// "Fragen zu diesem Ticket" on the ticket page (WICH-26.1): every question between management and IT & KI
// belongs to a ticket. Shows the questions of this ticket and – for management and IT & KI – the form to ask one.
import Link from "next/link";
import type { Messages } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/shell/viewer";
import { askQuestion } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";
import { Alert } from "@/components/ui/Alert";
import { QuestionCard } from "./QuestionCard";
import { Q_SELECT, type Question } from "./types";
import { MessageCircleQuestion, Send } from "lucide-react";

export async function TicketQuestions({
  ticketId, ticketKey, viewer, t, locale, asked, error,
}: { ticketId: string; ticketKey: string; viewer: Viewer; t: Messages["questions"]; locale: string; asked?: boolean; error?: string }) {
  const partner = viewer.viewAdmin || viewer.roles.includes("management");
  const supabase = await createClient();
  const [{ data }, { data: people }] = await Promise.all([
    supabase.from("ticket_questions").select(Q_SELECT).eq("ticket_id", ticketId).order("created_at"),
    partner ? supabase.rpc("question_partners") : Promise.resolve({ data: [] }),
  ]);
  const list = (data ?? []) as unknown as Question[];
  const others = ((people ?? []) as { id: string; name: string }[]).filter((p) => p.id !== viewer.id);
  if (!partner && list.length === 0) return null;
  const tb = t.ticketBox;
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const back = `/tickets/${ticketKey}#fragen`;
  const errorText = error ? (t.errors as Record<string, string>)[error] : null;

  return (
    <section id="fragen" className="card scroll-mt-24 space-y-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <MessageCircleQuestion className="h-5 w-5 text-brand" aria-hidden /> {tb.title}
        </h2>
        {partner && (
          <Link href="/bei-mir" className="text-sm text-brand hover:underline">
            {tb.openInbox}
          </Link>
        )}
      </div>
      {asked && <Alert kind="success">{t.asked}</Alert>}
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

      {partner && others.length > 0 && (
        <details className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-700" open={list.length === 0 && !!error}>
          <summary className="cursor-pointer font-semibold text-brand">{tb.ask}</summary>
          <form action={askQuestion} className="mt-3 space-y-3">
            <input type="hidden" name="ticket" value={ticketId} />
            <input type="hidden" name="key" value={ticketKey} />
            <input type="hidden" name="back" value={back} />
            <label className="block text-sm font-medium">
              {tb.to}
              <select name="to" required className="field mt-1 block w-full" defaultValue={others.length === 1 ? others[0].id : undefined}>
                {others.length > 1 && <option value="">–</option>}
                {others.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              {tb.titleLabel}
              <input name="title" required maxLength={200} placeholder={tb.titlePh} className="field mt-1 block w-full" />
            </label>
            <label className="block text-sm font-medium">
              {tb.shortLabel}
              <input name="short" maxLength={2000} className="field mt-1 block w-full" />
            </label>
            <label className="block text-sm font-medium">
              {tb.suggestionLabel}
              <textarea name="suggestion" rows={2} maxLength={1000} className="field mt-1 block w-full" />
            </label>
            <fieldset>
              <legend className="text-sm font-medium">{tb.choicesLabel}</legend>
              <div className="mt-1 grid gap-2 sm:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <input key={i} name={`choice${i}`} maxLength={80} className="field block w-full" aria-label={`${tb.choicesLabel} ${i}`} />
                ))}
              </div>
            </fieldset>
            <label className="block text-sm font-medium">
              {tb.moreLabel}
              <textarea name="more" rows={3} maxLength={10000} className="field mt-1 block w-full" />
            </label>
            <GermanHint />
            <p className="text-xs text-neutral-500">{tb.hint}</p>
            <button type="submit" className="btn btn-primary px-5 py-2.5">
              <Send className="h-5 w-5" aria-hidden /> {tb.submit}
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
