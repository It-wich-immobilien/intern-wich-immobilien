// /bei-mir/gesendet?id=… – "Gesendetes ändern" (Caleb 21.12.): IT changes what it sent, or links a ticket,
// as long as the other side has not answered. The database checks the same again (question_edit_sent).
import "../tickets.css";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { EditSent } from "@/components/questions/EditSent";
import { recentTicketIds } from "@/lib/tickets/recent";

export default async function EditSentPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { t } = await getMessages();
  const tq = t.questions;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const sp = await searchParams;
  if (!sp.id) redirect("/bei-mir");
  const me = viewer.actingAs?.id ?? viewer.id;
  const supabase = await createClient();
  const { data: q } = await supabase.from("ticket_questions")
    .select("id, title, short_text, more_context, ticket_id, asked_by, answer_kind, followup_at, status").eq("id", sp.id).maybeSingle();
  const editable = q && q.asked_by === me && !q.answer_kind && !q.followup_at && (q.status === "offen" || q.status === "ungelesen");
  if (!editable) redirect(`/bei-mir?f=${sp.id}`);
  const [{ data: tk }, recentIds] = await Promise.all([
    supabase.from("it_tickets").select("id, key, title, status").is("deleted_at", null).order("updated_at", { ascending: false }).limit(400),
    recentTicketIds(supabase, viewer.id, 5),
  ]);
  return (
    <div className="v2 lap bm">
      <div className="lap-r">
        <div className="lap-k eine">
          <div>
            <EditSent
              q={{ id: q.id, title: q.title ?? "", short_text: q.short_text ?? "", more_context: q.more_context ?? "", ticket_id: q.ticket_id }}
              tickets={(tk ?? []) as { id: string; key: string; title: string; status: string }[]} recentIds={recentIds}
              statusLabel={t.tickets.statuses as Record<string, string>} pickerT={tq.neu.picker} verknuepfen={tq.bp.neu.verknuepfen}
              errors={tq.errors as Record<string, string>} t={tq.bp.aendernG} />
          </div>
        </div>
      </div>
    </div>
  );
}
