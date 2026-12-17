// /bei-mir/neu – "+ Neu" (WICH-26.1), screens 1-17 to 1-19 of the build package. Only IT & KI writes in step 1.
// From a task's page (?ticket=KEY) the question gets the one line "Es geht um „…“." (Niclas, E-Mail 7, A4) – no ticket choice.
import "../tickets.css";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { NewQuestion } from "@/components/questions/NewQuestion";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const { t } = await getMessages();
  const tq = t.questions;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  if (!viewer.roles.includes("management") && !viewer.viewAdmin) redirect("/bei-mir");
  const sp = await searchParams;
  let ticketTitle: string | undefined;
  if (sp.ticket) {
    const supabase = await createClient();
    const { data } = await supabase.from("it_tickets").select("title").eq("key", sp.ticket).is("deleted_at", null).maybeSingle();
    ticketTitle = data?.title ?? undefined;
  }
  return (
    <div className="v2 lap bm">
      <div className="lap-r">
        <div className="lap-k eine">
          <div>
            <NewQuestion ticketKey={ticketTitle ? sp.ticket : undefined} ticketTitle={ticketTitle} errors={tq.errors as Record<string, string>} t={tq.bp.neu} />
          </div>
        </div>
      </div>
    </div>
  );
}
