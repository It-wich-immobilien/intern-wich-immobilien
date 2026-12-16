// /bei-mir/neu – "+ Neu" (WICH-26.1): write as you speak, Olivia (KI) makes a clear question out of it, check, send.
// Every question belongs to a ticket (Caleb 15.12.), so a ticket is chosen first (from the ticket page: ?ticket=KEY).
import "../tickets.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { NewQuestion } from "@/components/questions/NewQuestion";
import { recentTicketIds } from "@/lib/tickets/recent";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ ticket?: string; frageFehler?: string }> }) {
  const { t } = await getMessages();
  const tq = t.questions;
  const tn = tq.neu;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  if (!viewer.roles.includes("management") && !viewer.viewAdmin) redirect("/bei-mir");
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: tk }, { data: ppl }, recentIds] = await Promise.all([
    supabase.from("it_tickets").select("id, key, title, status").is("deleted_at", null).order("updated_at", { ascending: false }).limit(400),
    supabase.rpc("question_partners"),
    recentTicketIds(supabase, viewer.id, 5),
  ]);
  const tickets = (tk ?? []) as { id: string; key: string; title: string; status: string }[];
  const people = ((ppl ?? []) as { id: string; name: string }[]).filter((p) => p.id !== viewer.id);
  const pre = sp.ticket ? tickets.find((x) => x.key === sp.ticket)?.id : undefined;
  const errorText = sp.frageFehler ? (tq.errors as Record<string, string>)[sp.frageFehler] ?? tq.errors.generic : null;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="v2 lap bm">
        <div className="lap-r">
          <nav className="lap-o">
            <Link href="/bei-mir">{tq.v2.back}</Link>
          </nav>
          <div className="lap-k eine">
            <div>
              {errorText && <p className="ok fehler" role="alert" style={{ margin: "14px 28px 0" }}>{errorText}</p>}
              <NewQuestion tickets={tickets} recentIds={recentIds} statusLabel={t.tickets.statuses} people={people} defaultTicket={pre} errors={tq.errors as Record<string, string>} t={tn} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
