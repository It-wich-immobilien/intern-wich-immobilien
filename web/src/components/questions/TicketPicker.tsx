"use client";
// Pick the ticket a question belongs to (WICH-26.1, Caleb 16.12.): one search bar.
//   empty      → "Zuletzt bearbeitet" (the last five tickets you worked on)
//   typing     → matching tickets by number or words, open ones first; each with a link to open it
//   chosen     → a card "Gehört zu Ticket …" with "Ticket öffnen" and "Ändern"
//   optional   → "Ohne Ticket – später zuordnen" (allowNone)
import { useMemo, useState } from "react";

export type PickTicket = { id: string; key: string; title: string; status: string };
export const NO_TICKET = "none";
type T = { search: string; recent: string; results: string; none: string; open: string; change: string; belongsTo: string; noTicket: string; noTicketChosen: string };

export function TicketPicker({ tickets, recentIds, value, onChange, statusLabel, allowNone = false, t }: {
  tickets: PickTicket[]; recentIds: string[]; value: string; onChange: (id: string) => void;
  statusLabel: Record<string, string>; allowNone?: boolean; t: T;
}) {
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(tickets.map((x) => [x.id, x])), [tickets]);
  const chosen = value && value !== NO_TICKET ? byId.get(value) : undefined;

  if (chosen || value === NO_TICKET) {
    return (
      <div className="zeile-r tkt" style={{ alignItems: "center" }}>
        <span style={{ minWidth: 0 }}>
          <small>{chosen ? t.belongsTo : t.noTicketChosen}</small>
          {chosen && (
            <>
              <b>{chosen.key}</b> {chosen.title}
            </>
          )}
        </span>
        <span style={{ display: "flex", gap: 12, flex: "none" }}>
          {chosen && (
            <a href={`/tickets/${chosen.key}`} target="_blank" rel="noreferrer">
              <em>{t.open}</em>
            </a>
          )}
          <button type="button" onClick={() => onChange("")} style={{ color: "var(--ink)", fontWeight: 600, fontSize: 14 }}>
            {t.change}
          </button>
        </span>
      </div>
    );
  }

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const recent = recentIds.map((id) => byId.get(id)).filter((x): x is PickTicket => Boolean(x)).slice(0, 5);
  const hits = words.length
    ? tickets
        .filter((x) => words.every((w) => `${x.key} ${x.title}`.toLowerCase().includes(w)))
        .sort((a, b) => Number(a.status === "erledigt") - Number(b.status === "erledigt"))
        .slice(0, 15)
    : [];
  const row = (x: PickTicket) => (
    <div key={x.id} className="ball" style={{ display: "flex", alignItems: "center", gap: 10, padding: 0 }}>
      <button type="button" onClick={() => onChange(x.id)} style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, padding: "11px 0 11px 14px", textAlign: "left" }}>
        <b style={{ color: "var(--ink)", flex: "none" }}>{x.key}</b>
        <span style={{ flex: 1, minWidth: 0 }}>{x.title}</span>
        <small style={{ color: "var(--muted)", flex: "none" }}>{statusLabel[x.status] ?? x.status}</small>
      </button>
      <a href={`/tickets/${x.key}`} target="_blank" rel="noreferrer" title={t.open} style={{ flex: "none", padding: "11px 14px", color: "var(--ink)", fontSize: 13 }}>
        ↗
      </a>
    </div>
  );
  return (
    <div className="reihe" style={{ gap: 8 }}>
      <input type="search" className="feld" style={{ minHeight: 46 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} />
      {words.length === 0 ? (
        recent.length > 0 && (
          <>
            <h4 style={{ margin: "4px 2px 0", fontSize: 13.5, fontWeight: 600, color: "var(--muted)" }}>{t.recent}</h4>
            {recent.map(row)}
          </>
        )
      ) : (
        <>
          <h4 style={{ margin: "4px 2px 0", fontSize: 13.5, fontWeight: 600, color: "var(--muted)" }}>{t.results}</h4>
          {hits.length ? hits.map(row) : <p className="ruhe">{t.none}</p>}
        </>
      )}
      {allowNone && (
        <button type="button" className="kn t" onClick={() => onChange(NO_TICKET)} style={{ justifyContent: "flex-start" }}>
          {t.noTicket}
        </button>
      )}
    </div>
  );
}
