"use client";
// "Gesendetes ändern" (Caleb 21.12.): IT changes a sent question, info or request, or links a ticket,
// as long as the other side has not answered. Same look as + Neu (tickets.css).
import { useActionState, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { editSent } from "@/lib/questions/actions";
import { PendingButton } from "./PendingButton";
import { TicketPicker, type PickTicket } from "./TicketPicker";

type PickerT = Parameters<typeof TicketPicker>[0]["t"];
type T = { titel: string; hinweis: string; ueberschrift: string; kurz: string; mehr: string; speichern: string; abbrechen: string; ohneTicket: string };

export function EditSent({ q, tickets, recentIds, statusLabel, pickerT, verknuepfen, errors, t }: {
  q: { id: string; title: string; short_text: string; more_context: string; ticket_id: string | null };
  tickets: PickTicket[]; recentIds: string[]; statusLabel: Record<string, string>; pickerT: PickerT; verknuepfen: string;
  errors: Record<string, string>; t: T;
}) {
  const [state, action] = useActionState(editSent, null);
  const [picked, setPicked] = useState(q.ticket_id ?? "");
  const [pickOpen, setPickOpen] = useState(false);
  const ticket = tickets.find((x) => x.id === picked);
  const back = `/bei-mir?f=${q.id}`;
  return (
    <form action={action} style={{ display: "contents" }}>
      <input type="hidden" name="id" value={q.id} />
      {ticket && <input type="hidden" name="ticket" value={ticket.key} />}
      <div className="t-kopf"><Link href={back}>{t.abbrechen}</Link></div>
      <div className="t-inhalt">
        <h3>{t.titel}</h3>
        <p className="klein-t">{t.hinweis}</p>
        <label className="klein-t" htmlFor="eg-t">{t.ueberschrift}</label>
        <input id="eg-t" name="title" className="feld" defaultValue={q.title} required maxLength={200} />
        <label className="klein-t" htmlFor="eg-k">{t.kurz}</label>
        <textarea id="eg-k" name="short" className="feld" rows={2} defaultValue={q.short_text} />
        <label className="klein-t" htmlFor="eg-m">{t.mehr}</label>
        <textarea id="eg-m" name="more" className="feld" rows={5} defaultValue={q.more_context} />
        <button type="button" className="f-hilfe verkn" aria-expanded={pickOpen} onClick={() => setPickOpen(!pickOpen)}>
          {ticket ? `${ticket.key} ${ticket.title}` : verknuepfen}
          {pickOpen ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
        </button>
        {pickOpen && (
          <TicketPicker tickets={tickets} recentIds={recentIds} value={picked} statusLabel={statusLabel} t={pickerT}
            onChange={(id) => { setPicked(id); if (id) setPickOpen(false); }} />
        )}
        {ticket && (
          <button type="button" className="f-hilfe" onClick={() => setPicked("")}>{t.ohneTicket}</button>
        )}
      </div>
      <div className="t-unten">
        {state?.error && <div className="fehl" role="alert">{errors[state.error] ?? errors.generic}</div>}
        <PendingButton className="kn h">{t.speichern}</PendingButton>
        <Link href={back} className="kn">{t.abbrechen}</Link>
      </div>
    </form>
  );
}
