"use client";
// "Noch keinem Ticket zugeordnet" (WICH-26.1): choose a ticket and link the question to it.
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { linkTicket } from "@/lib/questions/actions";
import { TicketPicker, type PickTicket } from "./TicketPicker";

function Go({ label, disabled }: { label: string; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="kn h" disabled={disabled || pending} aria-busy={pending}>
      {label}
    </button>
  );
}

export function LinkTicket({ id, back, tickets, recentIds, statusLabel, t }: {
  id: string; back: string; tickets: PickTicket[]; recentIds: string[]; statusLabel: Record<string, string>;
  t: { title: string; link: string; picker: { search: string; recent: string; results: string; none: string; open: string; change: string; belongsTo: string; noTicket: string; noTicketChosen: string; all: string; openOnly: string } };
}) {
  const [ticket, setTicket] = useState("");
  return (
    <form action={linkTicket} className="kifrage" style={{ display: "grid", gap: 10 }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="ticket" value={ticket} />
      <small>{t.title}</small>
      <TicketPicker tickets={tickets} recentIds={recentIds} value={ticket} onChange={setTicket} statusLabel={statusLabel} t={t.picker} />
      {ticket && <Go label={t.link} disabled={!ticket} />}
    </form>
  );
}
