// /bei-mir/neu – "+ Neu" (WICH-26.1), screens 1-17 to 1-19 of the build package. Only IT & KI writes in step 1.
// From a task's page (?ticket=KEY) the question gets the one line "Es geht um „…“.". On the check screen "Mit Ticket verknüpfen"
// opens the ticket search (Caleb 17.12., until step 2 – a deviation from the build package, listed in the report).
import "../tickets.css";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { NewQuestion } from "@/components/questions/NewQuestion";
import { recentTicketIds } from "@/lib/tickets/recent";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ ticket?: string; zurueck?: string }> }) {
  const { t, locale } = await getMessages();
  const tq = t.questions;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  if (!viewer.roles.includes("management") && !viewer.viewAdmin) redirect("/bei-mir");
  const sp = await searchParams;
  const supabase = await createClient();
  // "Mit Ticket verknüpfen" on the check screen (Caleb 17.12., until step 2): the ticket search as before
  const [{ data: tk }, recentIds] = await Promise.all([
    supabase.from("it_tickets").select("id, key, title, status").is("deleted_at", null).order("updated_at", { ascending: false }).limit(400),
    recentTicketIds(supabase, viewer.id, 5),
  ]);
  const tickets = (tk ?? []) as { id: string; key: string; title: string; status: string }[];
  const ticketTitle = sp.ticket ? tickets.find((x) => x.key === sp.ticket)?.title : undefined;
  return (
    <div className="v2 lap bm">
      <div className="lap-r">
        <div className="lap-k eine">
          <div>
            <NewQuestion english={locale === "en"} ticketKey={ticketTitle ? sp.ticket : undefined} ticketTitle={ticketTitle} tickets={tickets} recentIds={recentIds}
              statusLabel={t.tickets.statuses as Record<string, string>} pickerT={tq.neu.picker} errors={tq.errors as Record<string, string>} t={tq.bp.neu} restore={sp.zurueck === "1"} />
          </div>
        </div>
      </div>
    </div>
  );
}
