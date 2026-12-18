// /admin/papierkorb – deleted tickets. Everyone who may edit a ticket can delete it (0047); it stays here 30 days,
// then the scheduled job removes it for good (with files). Restore with one click – sub-tickets that were deleted
// together with the ticket come back too. Data: admin_deleted_tickets (0030).
import Link from "next/link";
import { RotateCcw, Trash2 } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { restoreTicketForm } from "@/lib/tickets/actions";
import { Alert } from "@/components/ui/Alert";

const PURGE_DAYS = 30; // same as it_purge_due_ids (0047)

type Row = { id: string; key: string; title: string | null; series: string; deleted_at: string; deleted_by_name: string | null; confidential: boolean };

export default async function TrashPage({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const { t, locale } = await getMessages();
  const td = t.ideas.trash;
  const { ok, fehler } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_deleted_tickets");
  if (error) console.error("[papierkorb]", error.message);
  const rows = (data ?? []) as Row[];
  const day = (s: string) =>
    new Date(s).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeZone: "Europe/Berlin" });
  const fmt = (s: string) =>
    new Date(s).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

  return (
    <div className="card space-y-4 p-4 md:p-6">
      <h2 className="flex items-center gap-2 font-semibold">
        <Trash2 className="h-5 w-5 text-neutral-500" aria-hidden /> {td.title}
      </h2>
      <p className="text-sm text-neutral-600">{td.intro}</p>
      {ok && (
        <Alert kind="success">
          {td.restored.replace("{key}", ok)}{" "}
          <Link href={`/tickets/${ok}`} className="underline">
            {td.open}
          </Link>
        </Alert>
      )}
      {fehler && <Alert kind="error">{t.tickets.errors[fehler as keyof typeof t.tickets.errors] ?? t.tickets.errors.generic}</Alert>}
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">{td.empty}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <span className="w-20 shrink-0 text-xs font-semibold text-neutral-500">{r.key}</span>
              <span className="min-w-0 flex-1 truncate">{r.confidential ? td.confidential : r.title}</span>
              <span className="text-xs text-neutral-500">
                {fmt(r.deleted_at)} · {r.deleted_by_name ?? "–"} ·{" "}
                {td.purgeOn.replace("{date}", day(new Date(new Date(r.deleted_at).getTime() + PURGE_DAYS * 864e5).toISOString()))}
              </span>
              <form action={restoreTicketForm}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="key" value={r.key} />
                <button type="submit" className="btn btn-secondary py-1 text-xs">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {td.restore}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
