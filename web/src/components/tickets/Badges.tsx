// Small coloured labels for status and priority (used on lists, board and ticket page).
import type { Priority, Status } from "@/lib/tickets/types";
import { PRIORITY_STYLE } from "@/lib/tickets/types";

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
