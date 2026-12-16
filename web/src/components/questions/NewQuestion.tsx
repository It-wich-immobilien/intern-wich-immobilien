"use client";
// "+ Neu" (WICH-26.1, build package: screens 1-17 / 1-18, case 3): write as you speak → "Weiter" → Olivia (KI) makes a
// clear question out of it and asks only what is still missing → check → "Senden". Nothing goes out before "Senden" (O3).
import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { oliviaDraft, sendNew } from "@/lib/questions/actions";
import type { Draft, Kind } from "@/lib/questions/olivia";
import { NO_TICKET, TicketPicker, type PickTicket } from "./TicketPicker";

type T = {
  title: string; placeholder: string; noCustomerData: string; ticket: string; to: string; next: string; thinking: string;
  back: string; send: string; changeText: string; missing: string; missingCount: string; leaveEmpty: string; open: string;
  withoutOlivia: string; answersToTap: string; costs: string; perMonth: string; once: string; urgent: string;
  kinds: { frage: string; info: string; bitte: string; aufgabe: string; kauf: string };
  kindAsk: string; kindHint: string; costAsk: string; costOncePick: string; costMonthPick: string;
  why: { zeit: string; fehler: string; unlesbar: string; aus: string };
  retry: string; sendOpen: string;
  picker: { search: string; recent: string; results: string; none: string; open: string; change: string; belongsTo: string; noTicket: string; noTicketChosen: string; all: string; openOnly: string };
};

function Send({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className="kn h">
      {label}
    </button>
  );
}

const eur = (n: number) => `${n.toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;

export function NewQuestion({ tickets, recentIds, statusLabel, people, defaultTicket, t }: {
  tickets: PickTicket[]; recentIds: string[]; statusLabel: Record<string, string>; people: { id: string; name: string }[]; defaultTicket?: string; t: T;
}) {
  const [text, setText] = useState("");
  const [ticket, setTicket] = useState(defaultTicket ?? "");
  const [person, setPerson] = useState(people.length === 1 ? people[0].id : "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, start] = useTransition();
  const [kind, setKind] = useState<Kind | "">("");
  const [filled, setFilled] = useState<Record<number, boolean>>({});

  if (!draft) {
    return (
      <>
        <div className="t-inhalt">
          <h3>{t.title}</h3>
          <textarea className="feld" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.placeholder} autoFocus readOnly={busy} aria-busy={busy} style={busy ? { opacity: 0.6 } : undefined} />
          <p className="ruhe" style={{ textAlign: "left", padding: 0, fontSize: 13 }}>{t.noCustomerData}</p>
          <div className="f-feld" style={busy ? { opacity: 0.6, pointerEvents: "none" } : undefined}>
            <span>{t.kindAsk}</span>
            <div className="chips" role="radiogroup" aria-label={t.kindAsk}>
              {(["frage", "info", "kauf"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "an" : ""} onClick={() => setKind(k)}>
                  {t.kinds[k]}
                </button>
              ))}
            </div>
            <small className="ruhe" style={{ textAlign: "left", padding: 0, fontSize: 12.5 }}>{t.kindHint}</small>
          </div>
          <div className="f-feld" style={busy ? { opacity: 0.6, pointerEvents: "none" } : undefined}>
            <span>{t.ticket}</span>
            <TicketPicker tickets={tickets} recentIds={recentIds} value={ticket} onChange={setTicket} statusLabel={statusLabel} allowNone t={t.picker} />
          </div>
          {people.length > 1 && (
            <label className="f-feld">
              <span>{t.to}</span>
              <select className="feld ein" value={person} onChange={(e) => setPerson(e.target.value)} required disabled={busy} style={{ minHeight: 46 }}>
                <option value="">–</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="t-unten">
          <button
            type="button"
            className="kn h"
            disabled={busy || !text.trim() || !ticket || !person || !kind}
            onClick={() => kind && start(async () => { setFilled({}); setDraft(await oliviaDraft(text, kind)); })}
          >
            {busy ? t.thinking : t.next}
          </button>
        </div>
      </>
    );
  }

  // Empty fields are allowed (build package screen 1-18: "Leer heißt: noch offen"), but the button says so.
  const stillOpen = draft.fehlt.filter((_, i) => !filled[i]).length;
  // English version to read (only when the screen is English); what is sent stays German for the other side
  const en = draft.en ?? null;
  const show = {
    ueberschrift: en?.ueberschrift || draft.ueberschrift,
    kurztext: en ? en.kurztext : draft.kurztext,
    angaben: en && en.angaben.length === draft.angaben.length ? en.angaben : draft.angaben,
    antworten: en && en.antworten.length === draft.antworten.length ? en.antworten : draft.antworten,
    eilig: draft.eilig === "fehlt" ? draft.eilig : en?.eilig || draft.eilig,
    frage: (i: number) => en?.fehlt[i] || draft.fehlt[i]?.frage,
  };
  const wahl: Kind = draft.wahl ?? (draft.kosten ? "kauf" : draft.art === "info" ? "info" : "frage");
  const z = wahl === "info" ? "z-info" : wahl === "kauf" ? "z-geld" : "z-frage";
  const icon = wahl === "info" ? "i" : wahl === "kauf" ? "€" : "?";
  return (
    <form action={sendNew} style={{ display: "contents" }}>
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      <input type="hidden" name="ticket" value={ticket === NO_TICKET ? "" : ticket} />
      <input type="hidden" name="to" value={person} />
      <div className={`t-inhalt ${z}`}>
        <div className="t-marke">
          <i className="zei" aria-hidden="true">{icon}</i>
          {t.kinds[wahl]}
        </div>
        <h3>{show.ueberschrift}</h3>
        {show.kurztext && <p className="t-kurz">{show.kurztext}</p>}
        {wahl === "kauf" && !draft.kosten && (
          <div className="f-feld">
            <span>{t.costAsk}</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="feld ein" name="kostenEuro" inputMode="decimal" required placeholder="€" autoComplete="off" style={{ flex: 1 }} />
              <select className="feld ein" name="kostenMonat" defaultValue="0" style={{ width: "auto" }}>
                <option value="0">{t.costOncePick}</option>
                <option value="1">{t.costMonthPick}</option>
              </select>
            </div>
          </div>
        )}
        {draft.ohneOlivia && (
          <div className="kifrage" style={{ display: "grid", gap: 8 }}>
            <small>{draft.grund ? t.why[draft.grund] : ""}</small>
            {t.withoutOlivia}
            <button type="button" className="kn" disabled={busy} onClick={() => kind && start(async () => setDraft(await oliviaDraft(text, kind)))}>
              {busy ? t.thinking : t.retry}
            </button>
          </div>
        )}
        {(draft.kosten || show.angaben.length > 0 || draft.eilig) && (
          <dl className="fakten">
            {draft.kosten && (
              <div>
                <dt>{t.costs}</dt>
                <dd>{eur(draft.kosten.euro)} {draft.kosten.monatlich ? t.perMonth : t.once}</dd>
              </div>
            )}
            {show.angaben.map((a) => (
              <div key={a.name}>
                <dt>{a.name}</dt>
                <dd>{a.wert}</dd>
              </div>
            ))}
            {draft.eilig && (
              <div className={draft.eilig === "fehlt" ? "offen" : ""}>
                <dt>{t.urgent}</dt>
                <dd>{draft.eilig === "fehlt" ? t.open : show.eilig}</dd>
              </div>
            )}
          </dl>
        )}
        {show.antworten.length > 0 && (
          <div>
            <p className="ruhe" style={{ textAlign: "left", padding: "0 0 6px", fontSize: 13 }}>{t.answersToTap}</p>
            <div className="chips">
              {show.antworten.map((a) => (
                <button key={a} type="button" tabIndex={-1}>
                  {a}
                </button>
              ))}
            </div>
          </div>
        )}
        {draft.fehlt.length > 0 && (
          <>
            <div className="kifrage">
              <small>{t.missing}</small>
              {t.missingCount.replace("{n}", String(draft.fehlt.length))}
            </div>
            {draft.fehlt.map((f, i) => (
              <label key={f.name} className="f-feld">
                <span>{show.frage(i)}</span>
                <input className="feld ein" name={`fehlt${i}`} placeholder={t.leaveEmpty} autoComplete="off" onChange={(e) => setFilled((m) => ({ ...m, [i]: e.target.value.trim() !== "" }))} />
              </label>
            ))}
          </>
        )}
      </div>
      <div className="t-unten">
        <Send label={stillOpen ? t.sendOpen.replace("{n}", String(stillOpen)) : t.send} />
        <button type="button" className="kn" onClick={() => setDraft(null)}>
          {t.changeText}
        </button>
      </div>
    </form>
  );
}
