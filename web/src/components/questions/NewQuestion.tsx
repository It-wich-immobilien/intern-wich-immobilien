"use client";
// "+ Neu" for IT & KI (WICH-26.1), screens 1-17, 1-18 and 1-19 of the build package:
//   1-17  "Was brauchst du?" – one text field, "Bild dazu", "Weiter" (Olivia (KI) writes, she decides Frage / Info / Bitte)
//   1-18  check: what Olivia wrote, "Olivia (KI) fragt nur, was noch fehlt", the fields, "Senden" or "Text ändern"
//   1-19  a small purchase goes out as an info: "Bis 50 € entscheidest du selbst. Es geht als Info raus."
// With costs exactly Kosten, Wo, Kündigung (monthly only), Wenn nicht – without them it does not go out (Niclas, E-Mail 7, N2).
// Nothing is sent without "Senden" (O3). The picture is made small here and never goes to Olivia.
import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { oliviaDraft, sendNew, translateOlivia } from "@/lib/questions/actions";
import type { Draft, DraftEn } from "@/lib/questions/olivia";
import { ChevronDown, ChevronUp } from "lucide-react";
import { TicketPicker, type PickTicket } from "./TicketPicker";

type T = {
  zurueck: string; titel: string; ph: string; bild: string; bildWeg: string; weiter: string; schreibt: string; kundendaten: string;
  esGehtUm: string; art: { frage: string; info: string; aufgabe: string; eilig?: string }; kifrage: string; oliviaFragt?: string; angabe: string; angaben: string;
  leerOffen: string; hierSchreiben: string; kuendPh: string; selbst: string; senden: string; textAendern: string; pflicht: string;
  einmalig: string; imMonat: string; kosten: string; ohneOlivia: string; nochmal: string; verknuepfen: string; uebersetzt: string; gehtDeutsch: string; gehtDeutschText: string; immerDeutsch: string; bildEingefuegt: string; bildTipp: string;
};
type PickerT = Parameters<typeof TicketPicker>[0]["t"];

function Send({ label, ready }: { label: string; ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || !ready} aria-busy={pending} className="kn h">
      {label}
    </button>
  );
}

// make the picture small (longest side 1280 px, JPEG) so it fits through the form
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.75);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const KEEP = "wich-neu-zurueck";

export function NewQuestion({ english, ticketKey, ticketTitle, tickets, recentIds, statusLabel, pickerT, errors, t, restore }: {
  english: boolean; restore?: boolean; ticketKey?: string; ticketTitle?: string; tickets: PickTicket[]; recentIds: string[]; statusLabel: Record<string, string>; pickerT: PickerT;
  errors: Record<string, string>; t: T;
}) {
  const [text, setText] = useState("");
  const [bild, setBild] = useState<{ name: string; data: string } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Z7 "Rückgängig" right after sending (Niclas 24.12.): "+ Neu" opens again with the text and the picture.
  // Kept only in this browser tab (sessionStorage), never in the address.
  useEffect(() => {
    if (!restore) return;
    try {
      const raw = sessionStorage.getItem(KEEP);
      sessionStorage.removeItem(KEEP);
      const k = raw ? (JSON.parse(raw) as { text?: string; bild?: { name: string; data: string } | null }) : null;
      if (k?.text) setText(k.text);
      if (k?.bild?.data) setBild(k.bild);
    } catch { /* nothing kept */ }
  }, [restore]);
  // "Bild dazu" also with Ctrl + V (Niclas 18.12.): a pasted picture becomes the picture of this question
  useEffect(() => {
    if (draft) return;
    const paste = async (e: ClipboardEvent) => {
      const img = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!img) return;
      e.preventDefault();
      setBild({ name: img.name && img.name !== "image.png" ? img.name : t.bildEingefuegt, data: await shrink(img) });
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [draft, t.bildEingefuegt]);
  const [busy, start] = useTransition();
  const [filled, setFilled] = useState<Record<number, string>>({});
  // 2-02: the answer to Olivia's one question – a chip or an own text
  const [eine, setEine] = useState("");
  const [sent, sendAction] = useActionState(sendNew, null);
  // English screen: the German draft is translated to read; switching the language back shows the German again
  const [tr, setTr] = useState<{ of: Draft; en: DraftEn | null } | null>(null);
  useEffect(() => {
    if (!english || !draft || draft.ohneOlivia || tr?.of === draft) return;
    let live = true;
    translateOlivia(draft).then((en) => { if (live) setTr({ of: draft, en }); }).catch(() => { if (live) setTr({ of: draft, en: null }); });
    return () => { live = false; };
  }, [english, draft, tr]);
  const translating = english && !!draft && !draft.ohneOlivia && tr?.of !== draft;
  // "Mit Ticket verknüpfen": closed → button; open → search; chosen → card with "Ändern"
  const [pickOpen, setPickOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const pickedTicket = tickets.find((x) => x.id === picked);
  const linkKey = ticketKey ?? pickedTicket?.key;
  const linkTitle = ticketTitle ?? pickedTicket?.title;
  const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;

  // ---------- 1-17 ----------
  if (!draft) {
    return (
      <div style={{ display: "contents" }}>
        <div className="t-kopf"><Link href="/bei-mir">{t.zurueck}</Link></div>
        <div className="t-inhalt">
          <h3>{t.titel}</h3>
          <textarea className="feld" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.ph} autoFocus readOnly={busy} />
          {ticketTitle && <p className="ruhe li">{t.esGehtUm.replace("{t}", ticketTitle)}</p>}
          <p className="ruhe li">{t.kundendaten}</p>
          {english && <div className="de-hinweis" role="note"><b>{t.gehtDeutsch}</b><span>{t.immerDeutsch}</span></div>}
          <div className="n-zeile">
            {bild ? (
              <>
                <span className="dazu k">{bild.name}</span>
                <button type="button" onClick={() => setBild(null)}>{t.bildWeg}</button>
              </>
            ) : (
              <label className="dazu" title={t.bildTipp}>
                {t.bild}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setBild({ name: f.name, data: await shrink(f) });
                  }}
                />
              </label>
            )}
          </div>
        </div>
        <div className="t-unten">
          <button type="button" className="kn h" disabled={busy || !text.trim()} aria-busy={busy}
            onClick={() => start(async () => { setFilled({}); setEine(""); setDraft(await oliviaDraft(text)); })}>
            {busy ? t.schreibt : t.weiter}
          </button>
        </div>
      </div>
    );
  }

  // ---------- 1-18 / 1-19 ----------
  const aufgabe = draft.art === "aufgabe";
  const eilig = aufgabe && !!draft.eilig;
  const art = draft.art === "info" ? "info" : draft.art === "bitte" || aufgabe ? "aufgabe" : "frage";
  const zei = eilig ? "!" : { frage: "?", info: "i", aufgabe: "+" }[art];
  const en = english && tr?.of === draft ? tr.en : null;
  const kurz = linkTitle ? t.esGehtUm.replace("{t}", linkTitle) : en ? en.kurztext : draft.kurztext;
  const angaben = en && en.angaben.length === draft.angaben.length ? en.angaben : draft.angaben;
  const facts = [
    ...(draft.kosten && !draft.selbst ? [{ name: t.kosten, wert: `${eur(draft.kosten.euro)} ${draft.kosten.monatlich ? t.imMonat : t.einmalig}` }] : []),
    ...angaben,
  ];
  const need = draft.kostenFehlt ?? [];
  const ready = draft.fehlt.every((f, i) => !need.includes(f.name) || (filled[i] ?? "").trim() !== "");
  return (
    <form action={sendAction} style={{ display: "contents" }} onSubmit={() => {
      try { sessionStorage.setItem(KEEP, JSON.stringify({ text, bild })); } catch { try { sessionStorage.setItem(KEEP, JSON.stringify({ text })); } catch { /* full */ } }
    }}>
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      {english && <input type="hidden" name="english" value="1" />}
      {linkKey && <input type="hidden" name="ticket" value={linkKey} />}
      {bild && <input type="hidden" name="bild" value={bild.data} />}
      {draft.eineFrage && <input type="hidden" name="eine" value={eine} />}
      <div className="t-kopf"><button type="button" onClick={() => setDraft(null)}>{t.zurueck}</button></div>
      <div className={`t-inhalt z-${eilig ? "eilig" : art}`}>
        <div className="t-marke"><i className="zei" aria-hidden="true">{zei}</i>{eilig ? (t.art.eilig ?? "Eilig") : t.art[art]}</div>
        {translating ? (
          // English screen: nothing German flashes up, Olivia translates first (about a second)
          <p className="ruhe li">{t.uebersetzt}</p>
        ) : (
          <>
            <h3>{en?.ueberschrift || draft.ueberschrift}</h3>
            {kurz && <p className="t-kurz">{kurz}</p>}
            {/* 1-19: a small purchase shows only heading, one sentence and the note */}
            {facts.length > 0 && !draft.selbst && (
              <dl className="fakten">{facts.map((f, i) => <div key={i}><dt>{f.name}</dt><dd>{f.wert}</dd></div>)}</dl>
            )}
            {draft.selbst && <p className="ruhe li">{t.selbst}</p>}
            {draft.ohneOlivia && (
              <p className="ruhe li">{t.ohneOlivia} <button type="button" className="f-hilfe" onClick={() => start(async () => setDraft(await oliviaDraft(text)))}>{t.nochmal}</button></p>
            )}
            {/* 2-02: Olivia (KI) asks the management at most one question, with answers to tap or an own text */}
            {draft.eineFrage && (
              <>
                <div className="kifrage"><small>{t.oliviaFragt ?? "Olivia (KI) fragt"}</small>{draft.eineFrage.frage}</div>
                <div className="chips">
                  {draft.eineFrage.antworten.map((a) => (
                    <button key={a} type="button" className={eine === a ? "an" : ""} aria-pressed={eine === a} onClick={() => setEine(eine === a ? "" : a)}>{a}</button>
                  ))}
                </div>
                <input className="feld ein" autoComplete="off" placeholder={t.hierSchreiben}
                  value={draft.eineFrage.antworten.includes(eine) ? "" : eine} onChange={(e) => setEine(e.target.value)} />
              </>
            )}
            {draft.fehlt.length > 0 && (
              <div className="kifrage"><small>{t.kifrage}</small>{draft.fehlt.length === 1 ? t.angabe : t.angaben.replace("{n}", String(draft.fehlt.length))}</div>
            )}
            {draft.fehlt.map((f, i) => (
              <label key={f.name + i} className="f-feld">
                <span>{(en && en.fehlt.length === draft.fehlt.length && en.fehlt[i]) || f.frage}</span>
                <input className="feld ein" name={`fehlt${i}`} autoComplete="off" value={filled[i] ?? ""}
                  onChange={(e) => setFilled((m) => ({ ...m, [i]: e.target.value }))}
                  placeholder={need.includes(f.name) ? (f.name === "Kündigung" ? t.kuendPh : t.hierSchreiben) : t.leerOffen} />
              </label>
            ))}
            {/* English screen: the German text is what goes out and what counts */}
            {english && (en ? (
              <div className="de-hinweis" role="note">
                <b>{t.gehtDeutsch}</b>
                <span>{t.gehtDeutschText}</span>
                <div className="de-text"><strong>{draft.ueberschrift}</strong>{draft.kurztext}</div>
              </div>
            ) : (
              <div className="de-hinweis" role="note"><b>{t.gehtDeutsch}</b><span>{t.gehtDeutschText}</span></div>
            ))}
          </>
        )}
        {!ticketKey && !aufgabe && (
          <>
            {/* text link that opens and closes the ticket search (Caleb 17.12.) */}
            <button type="button" className="f-hilfe verkn" aria-expanded={pickOpen} onClick={() => setPickOpen(!pickOpen)}>
              {pickedTicket ? `${pickedTicket.key} ${pickedTicket.title}` : t.verknuepfen}
              {pickOpen ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
            </button>
            {pickOpen && (
              <TicketPicker tickets={tickets} recentIds={recentIds} value={picked} statusLabel={statusLabel} t={pickerT}
                onChange={(id) => { setPicked(id); if (id) setPickOpen(false); }} />
            )}
          </>
        )}
      </div>
      <div className="t-unten">
        {/* 1-18 has no note under the fields: "Senden" stays inactive until everything is filled in (Caleb 21.12.) */}
        {sent?.error && <div className="fehl" role="alert">{errors[sent.error] ?? errors.generic}</div>}
        <Send label={t.senden} ready={ready && !translating} />
        <button type="button" className="kn" onClick={() => setDraft(null)}>{t.textAendern}</button>
      </div>
    </form>
  );
}
