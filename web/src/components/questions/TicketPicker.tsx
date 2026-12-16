"use client";
// Pick the ticket a question belongs to (WICH-26.1, Caleb 16.12.): search by number or words, filter by status,
// and the last five tickets you worked on on top – so you rarely have to search at all.
import { useMemo, useState } from "react";

export type PickTicket = { id: string; key: string; title: string; status: string };
type T = { search: string; recent: string; results: string; none: string; filters: Record<"offen" | "in_arbeit" | "pruefung" | "erledigt" | "alle", string> };
type Filter = keyof T["filters"];

export function TicketPicker({ tickets, recentIds, value, onChange, statusLabel, t }: {
  tickets: PickTicket[]; recentIds: string[]; value: string; onChange: (id: string) => void;
  statusLabel: Record<string, string>; t: T;
}) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filter>("offen");
  const byId = useMemo(() => new Map(tickets.map((x) => [x.id, x])), [tickets]);
  const recent = recentIds.map((id) => byId.get(id)).filter((x): x is PickTicket => Boolean(x)).slice(0, 5);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = tickets
    .filter((x) => (f === "alle" ? true : f === "offen" ? x.status !== "erledigt" : x.status === f))
    .filter((x) => words.every((w) => `${x.key} ${x.title}`.toLowerCase().includes(w)))
    .slice(0, 25);
  const row = (x: PickTicket) => (
    <button
      type="button"
      key={x.id}
      onClick={() => onChange(x.id)}
      aria-pressed={value === x.id}
      className={`ball${value === x.id ? " gewaehlt" : ""}`}
      style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left" }}
    >
      <b style={{ color: "var(--ink)", flex: "none" }}>{x.key}</b>
      <span style={{ flex: 1, minWidth: 0 }}>{x.title}</span>
      <small style={{ color: "var(--muted)", flex: "none" }}>{statusLabel[x.status] ?? x.status}</small>
    </button>
  );
  return (
    <div className="reihe" style={{ gap: 8 }}>
      <input className="feld" style={{ minHeight: 46 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} />
      <div className="chips">
        {(Object.keys(t.filters) as Filter[]).map((k) => (
          <button type="button" key={k} className={f === k ? "an" : ""} onClick={() => setF(k)}>
            {t.filters[k]}
          </button>
        ))}
      </div>
      {!q && recent.length > 0 && (
        <>
          <h4 className="gr" style={{ margin: "6px 2px 0", fontSize: 13.5, color: "var(--muted)" }}>{t.recent}</h4>
          {recent.map(row)}
        </>
      )}
      <h4 className="gr" style={{ margin: "6px 2px 0", fontSize: 13.5, color: "var(--muted)" }}>{t.results}</h4>
      {hits.length ? hits.map(row) : <p className="ruhe">{t.none}</p>}
    </div>
  );
}
