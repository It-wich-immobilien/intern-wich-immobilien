"use server";
// Plan › Woche: put a marketing ticket on a day (due date), move it a day, or take the date away.
// Goes through updateTicketResult → it_update, so the same rights apply as on the ticket page.
import { redirect } from "next/navigation";
import { updateTicketResult } from "@/lib/tickets/actions";

// back to the same view (week, filter); only these parameters, nothing from outside
function back(formData: FormData, extra = "") {
  const w = Number(formData.get("w") ?? 0);
  const wer = formData.get("wer") === "alle" ? "alle" : "meine";
  return `/marketing?tab=plan&sicht=woche&wer=${wer}${Number.isInteger(w) && w !== 0 ? `&w=${Math.max(-8, Math.min(8, w))}` : ""}${extra}#woche`;
}

export async function planTag(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const due = String(formData.get("due") ?? "");
  if (!id || (due !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(due))) redirect(back(formData, "&fehler=missingFields"));
  const r = await updateTicketResult({ ticketId: id, due: due === "" ? null : due });
  if (!r.ok) redirect(back(formData, `&fehler=${encodeURIComponent(r.error)}`));
  redirect(back(formData));
}
