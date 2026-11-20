// Small coloured labels for status and priority (used on lists, board and ticket page).
import type { Messages } from "@/i18n/config";
import type { IdeaState, Priority, Status } from "@/lib/tickets/types";
import { ideaState, PRIORITY_STYLE } from "@/lib/tickets/types";

const STATUS_STYLE: Record<Status, string> = {
  neu: "bg-blue-100 text-blue-800",
  in_arbeit: "bg-amber-100 text-amber-900",
  wartet: "bg-neutral-200 text-neutral-700",
  pruefung: "bg-brand/10 text-brand",
  erledigt: "bg-green-50 text-green-700",
};

export function StatusBadge({ status, label }: { status: Status; label: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{label}</span>;
}

export function PriorityBadge({ priority, label }: { priority: Priority; label: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${PRIORITY_STYLE[priority]}`}>{label}</span>;
}

const IDEA_STYLE: Record<IdeaState, string> = {
  neu: "bg-violet-100 text-violet-800",
  diskussion: "bg-amber-100 text-amber-900",
  zurueck: "bg-orange-100 text-orange-900",
  angenommen: "bg-green-50 text-green-700",
  abgelehnt: "bg-neutral-200 text-neutral-600",
};

// Status of any ticket – ideas show their own steps (In Diskussion, Zurück an Ersteller:in, Angenommen …)
export function TicketStatusBadge({
  ticket,
  tt,
}: {
  ticket: { series: string; status: Status; idea_outcome?: string | null };
  tt: Messages["tickets"];
}) {
  if (ticket.series === "IDEE") {
    const s = ideaState(ticket);
    return <span className={`rounded px-2 py-0.5 text-xs font-medium ${IDEA_STYLE[s]}`}>{tt.ideaStates[s]}</span>;
  }
  return <StatusBadge status={ticket.status} label={tt.statuses[ticket.status]} />;
}
