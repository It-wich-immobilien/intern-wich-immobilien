"use client";
// The buttons at the bottom of an opened Frage, Info or Bitte (WICH-26.1), exactly as in the build package:
// button table 3-knoepfe.md, screens 1-04 to 1-21, the forms of the demo (MOD: header, "Abbrechen", field, send button).
// An empty required field is not sent: "Schreib kurz etwas in das Feld." (1-11).
import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { answerFollowup, answerQuestion, bookPurchase, commitTask, earlierTask, importantTask, klapptTask, markSeen, notEarlierTask, planTask, releaseTask, replyQuestion, returnTask, undoPurchase } from "@/lib/questions/actions";
import type { Mode } from "@/lib/questions/view";

type ModT = string[]; // [title, send label] – from the JSON, so typed as a list
export type ActionT = {
  ja: string; jaZusatz: string; nein: string; rueckfrage: string; etwasAnderes: string; gesehen: string; erledigt: string;
  erledigtZusatz: string; gehtNicht: string; istGekauft: string; istGebucht: string; gekuendigt: string; zurueckgegeben: string;
  bleibt: string; antwortAendern: string; abbrechen: string; hierSchreiben: string; leerFehler: string; zusatzPh: string;
  deineAntwort: string; antwortSenden: string;
  mod: { zusatz: ModT; nein: ModT; frage: ModT; anders: ModT; ezusatz: ModT; gehtnicht: ModT };
};
type Form = keyof ActionT["mod"];
// Teil B, Baustein 4 (2-14, 2-21, 2-22): texts from bp.plan
export type TaskT = {
  wichtig: string; nichtWichtig: string; frueher: string; frueherKopf: string; senden: string; soMachen: string;
  tageAendern: string; tageZusagen: string; nichtFrueher: string; nichtFrueherKopf: string; grundFehlt: string;
};
type TaskForm = "frueher" | "nichtfrueher" | "tage" | "fzusatz" | "fnein";
// Baustein 6 (2-17 to 2-20): texts from bp.frei
export type FreiT = {
  freigeben: string; mitZusatz: string; nichtFrei: string; zusatzKopf: string; zusatzSenden: string; neinKopf: string;
  neinSenden: string; stelleHilfe: string; stelleGesetzt: string; stelleWeg: string; leer: string;
};

function Kn({ children, primary = false, name, value }: { children: React.ReactNode; primary?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending} className={`kn${primary ? " h" : ""}`}>
      {children}
    </button>
  );
}

// demo: knoepfe() – up to three buttons below each other, from four on the last two side by side
function Buttons({ items }: { items: React.ReactNode[] }) {
  if (items.length < 4) return <>{items}</>;
  return (
    <>
      {items.slice(0, -2)}
      <div className="reihe zwei">{items.slice(-2)}</div>
    </>
  );
}

export function DetailActions({
  mode, id, back, choices = [], purchase, aendernHref, rfrageHref, tag, neu, task, frei, t,
}: {
  mode: Mode; id: string; back: string; choices?: string[];
  purchase?: { id: string; recurring: boolean } | null; aendernHref?: string; rfrageHref?: string;
  // 2-05 (WICH-26.2): the proposed day (T2/T3) and the page to choose another one
  tag?: { label: string; due: string; href: string; anderer: string };
  // Teil B (2-11 to 2-13): "Ja, klappt" and the page for a new day with a reason
  neu?: { href: string; urgent: boolean; ja: string; tagLabel: string; neinLabel: string; fertigHref: string; fertig: string };
  // Baustein 4: „Wichtig“, „Früher nötig“ (management), the plan (IT & KI)
  task?: { important: boolean; canEarlier: boolean; rows: { id: string; title: string; day: string }[]; today: string; t: TaskT };
  // Baustein 6: release; pictures of „Fertig melden“ to mark a spot (F4)
  frei?: { pics: { file: string; src: string }[]; t: FreiT };
  t: ActionT;
}) {
  const [open, setOpen] = useState<Form | null>(null);
  const [tf, setTf] = useState<TaskForm | null>(null);
  const [mark, setMark] = useState<{ file: string; x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(false);
  if (mode === "none") return null;
  const hidden = (kind?: string) => (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {kind && <input type="hidden" name="kind" value={kind} />}
    </>
  );

  // Baustein 4: a form of the task is open – "Bis wann brauchst du es, und warum?" (2-22), "Warum geht es nicht früher?",
  // "Tage ändern" (one day per row of the plan)
  // 2-20 (F4) / F3: „Was passt nicht?“ with a spot in a picture, „Freigeben, und was noch?“
  if (tf && frei && (tf === "fzusatz" || tf === "fnein")) {
    const k = frei.t;
    const nein = tf === "fnein";
    return (
      <form
        action={nein ? returnTask : releaseTask}
        className="t-unten"
        onSubmit={(e) => {
          if (!String(new FormData(e.currentTarget).get("text") ?? "").trim()) {
            e.preventDefault();
            setEmpty(true);
            e.currentTarget.querySelector("textarea")?.focus();
          }
        }}
      >
        {hidden()}
        {!nein && <input type="hidden" name="zusatz" value="1" />}
        {nein && <input type="hidden" name="stelle" value={mark ? JSON.stringify(mark) : ""} />}
        <div className="s-kopf"><b>{nein ? k.neinKopf : k.zusatzKopf}</b>
          <button type="button" onClick={() => { setTf(null); setEmpty(false); setMark(null); }}>{t.abbrechen}</button></div>
        {nein && frei.pics.length > 0 && (
          <>
            <small>{mark ? k.stelleGesetzt.replace("{n}", String(frei.pics.findIndex((x) => x.file === mark.file) + 1)) : k.stelleHilfe}</small>
            <div style={{ display: "flex", gap: 8, overflowX: "auto", margin: "6px 0" }}>
              {frei.pics.map((x) => (
                <div key={x.file} style={{ position: "relative", flex: "0 0 auto", width: 160, cursor: "crosshair" }}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setMark({ file: x.file, x: Math.round(((e.clientX - r.left) / r.width) * 100), y: Math.round(((e.clientY - r.top) / r.height) * 100) });
                  }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.src} alt="" style={{ width: "100%", borderRadius: 8, display: "block" }} />
                  {mark?.file === x.file && (
                    <span aria-hidden style={{ position: "absolute", left: `${mark.x}%`, top: `${mark.y}%`, width: 22, height: 22, marginLeft: -11, marginTop: -11,
                      borderRadius: "50%", border: "3px solid #dc2626", background: "rgba(220,38,38,.15)" }} />
                  )}
                </div>
              ))}
            </div>
            {mark && <button type="button" className="f-hilfe" onClick={() => setMark(null)}>{k.stelleWeg}</button>}
          </>
        )}
        <textarea name="text" rows={2} autoFocus className="feld" placeholder={t.hierSchreiben} onInput={() => setEmpty(false)} />
        {empty && <div className="fehl" role="alert">{k.leer}</div>}
        <Kn primary>{nein ? k.neinSenden : k.zusatzSenden}</Kn>
      </form>
    );
  }

  if (tf && task) {
    const k = task.t;
    const cancel = <button type="button" onClick={() => { setTf(null); setEmpty(false); }}>{t.abbrechen}</button>;
    if (tf === "tage") {
      return (
        <form action={planTask} className="t-unten">
          {hidden()}
          <div className="s-kopf"><b>{k.tageAendern}</b>{cancel}</div>
          {task.rows.map((x) => (
            <label key={x.id} className="planzeile" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center", margin: "6px 0" }}>
              <span>{x.title}</span>
              <input type="date" name={`day_${x.id}`} defaultValue={x.day} min={task.today} required className="feld" style={{ width: "auto" }} />
            </label>
          ))}
          <Kn primary>{k.tageZusagen}</Kn>
        </form>
      );
    }
    return (
      <form
        action={tf === "frueher" ? earlierTask : notEarlierTask}
        className="t-unten"
        onSubmit={(e) => {
          if (!String(new FormData(e.currentTarget).get("text") ?? "").trim()) {
            e.preventDefault();
            setEmpty(true);
            e.currentTarget.querySelector("textarea")?.focus();
          }
        }}
      >
        {hidden()}
        <div className="s-kopf"><b>{tf === "frueher" ? k.frueherKopf : k.nichtFrueherKopf}</b>{cancel}</div>
        <textarea name="text" rows={2} autoFocus className="feld" placeholder={t.hierSchreiben} onInput={() => setEmpty(false)} />
        {empty && <div className="fehl" role="alert">{k.grundFehlt}</div>}
        <Kn primary>{k.senden}</Kn>
      </form>
    );
  }

  // a form is open (MOD): header with "Abbrechen", field, send button
  if (open) {
    const kind = { zusatz: "ja_zusatz", nein: "nein", frage: "rueckfrage", anders: "auswahl", ezusatz: "bitte_ok", gehtnicht: "bitte_nein" }[open];
    const optional = open === "ezusatz";
    const action = mode === "rf_wahl" && open === "anders" ? answerFollowup : answerQuestion;
    return (
      <form
        action={action}
        className="t-unten"
        onSubmit={(e) => {
          const v = String(new FormData(e.currentTarget).get("text") ?? "").trim();
          if (!optional && !v) {
            e.preventDefault();
            setEmpty(true);
            // back into the field, so the next key lands there (the first letter got lost before)
            e.currentTarget.querySelector("textarea")?.focus();
          }
        }}
      >
        {hidden(kind)}
        <div className="s-kopf">
          <b>{t.mod[open][0]}</b>
          <button type="button" onClick={() => { setOpen(null); setEmpty(false); }}>
            {t.abbrechen}
          </button>
        </div>
        <textarea name="text" rows={2} autoFocus className="feld" placeholder={open === "zusatz" ? t.zusatzPh : t.hierSchreiben} onInput={() => setEmpty(false)} />
        {empty && <div className="fehl" role="alert">{t.leerFehler}</div>}
        <Kn primary>{t.mod[open][1]}</Kn>
      </form>
    );
  }

  const R = rfrageHref ? (
    <Link key="r" href={rfrageHref} className="kn">{t.rueckfrage}</Link>
  ) : (
    <button key="r" type="button" className="kn" onClick={() => setOpen("frage")}>{t.rueckfrage}</button>
  );
  const one = (kind: string, label: string, primary = false, text?: string, act: typeof answerQuestion = answerQuestion) => (
    <form key={kind + label} action={act}>
      {hidden(kind)}
      {text != null && <input type="hidden" name="text" value={text} />}
      <Kn primary={primary}>{label}</Kn>
    </form>
  );
  const btn = (f: Form, label: string) => (
    <button key={f} type="button" className="kn" onClick={() => setOpen(f)}>{label}</button>
  );

  // IT & KI answers a free Rückfrage of the management (demo: feld "Deine Antwort" → "Antwort senden"),
  // and since step 2 also a question of the management (2-09, A7: the answer goes back as an info)
  if (mode === "rf_text" || mode === "it_antwort") {
    return (
      <form
        action={mode === "it_antwort" ? replyQuestion : answerFollowup}
        className="t-unten"
        onSubmit={(e) => {
          if (!String(new FormData(e.currentTarget).get("text") ?? "").trim()) {
            e.preventDefault();
            setEmpty(true);
            // back into the field, so the next key lands there (the first letter got lost before)
            e.currentTarget.querySelector("textarea")?.focus();
          }
        }}
      >
        {hidden()}
        <div className="s-kopf"><b>{t.deineAntwort}</b></div>
        <textarea name="text" rows={2} className="feld" placeholder={t.hierSchreiben} onInput={() => setEmpty(false)} />
        {empty && <div className="fehl" role="alert">{t.leerFehler}</div>}
        {/* laptop-1 / 3-knoepfe: an open Rückfrage with IT & KI has "Antwort senden" and "Rückfrage" (Niclas E-Mail 12, 7) */}
        {rfrageHref ? (
          <div className="reihe zwei">
            <Kn primary>{t.antwortSenden}</Kn>
            <Link href={rfrageHref} className="kn">{t.rueckfrage}</Link>
          </div>
        ) : (
          <Kn primary>{t.antwortSenden}</Kn>
        )}
      </form>
    );
  }

  let items: React.ReactNode[] = [];
  switch (mode) {
    case "gf_frage": // 1-04
      items = [one("ja", t.ja, true), btn("zusatz", t.jaZusatz), btn("nein", t.nein), R];
      break;
    case "gf_wahl": // 1-09: answers to tap, "Etwas anderes", Rückfrage
      items = [...choices.map((c, i) => one("auswahl", c, i === 0, c)), btn("anders", t.etwasAnderes), R];
      break;
    case "rf_wahl": // the answer to a Rückfrage of IT & KI, by tapping
      // 1-09 / 3-knoepfe (Niclas E-Mail 13): answers to tap, "Etwas anderes" and "Rückfrage"
      items = [...choices.map((c, i) => one("", c, i === 0, c, answerFollowup)), btn("anders", t.etwasAnderes), R];
      break;
    case "gf_bitte":
      items = [one("bitte_ok", t.erledigt, true), btn("ezusatz", t.erledigtZusatz), btn("gehtnicht", t.gehtNicht), R];
      break;
    case "seen": // 1-12
      items = [
        <form key="g" action={markSeen}>{hidden()}<Kn primary>{t.gesehen}</Kn></form>,
        R,
      ];
      break;
    case "it_seen":
      items = [<form key="g" action={markSeen}>{hidden()}<Kn primary>{t.gesehen}</Kn></form>, R];
      break;
    case "it_book": // 1-20
      items = [
        <form key="b" action={bookPurchase}>
          <input type="hidden" name="id" value={purchase?.id ?? ""} />
          <input type="hidden" name="back" value={back} />
          <Kn primary>{purchase?.recurring ? t.istGebucht : t.istGekauft}</Kn>
        </form>,
        R,
      ];
      break;
    case "it_kuend": // 1-21
    case "it_zurueck": {
      const results: ["gekuendigt" | "zurueckgegeben" | "bleibt", string][] =
        mode === "it_kuend" ? [["gekuendigt", t.gekuendigt]] : [["zurueckgegeben", t.zurueckgegeben], ["bleibt", t.bleibt]];
      items = results.map(([res, label], i) => (
        <form key={res} action={undoPurchase}>
          <input type="hidden" name="id" value={purchase?.id ?? ""} />
          <input type="hidden" name="result" value={res} />
          <input type="hidden" name="back" value={back} />
          <Kn primary={i === 0}>{label}</Kn>
        </form>
      ));
      if (mode === "it_kuend") items.push(R);
      break;
    }
    case "gf_aendern":
      items = [<Link key="a" href={aendernHref ?? back} className="kn">{t.antwortAendern}</Link>, R];
      break;
    case "it_tag": // 2-05: "Bis morgen" (the proposal) · "Anderer Tag" · "Rückfrage"
      items = tag
        ? [
            <form key="t" action={commitTask}>
              {hidden()}
              <input type="hidden" name="due" value={tag.due} />
              <Kn primary>{tag.label}</Kn>
            </form>,
            <Link key="a" href={tag.href} className="kn">{tag.anderer}</Link>,
            R,
          ]
        : [R];
      break;
    case "gf_aendern_nur": // since 0120 also "Rückfrage" on a finished question (Caleb 24.12.)
      items = [<Link key="a" href={aendernHref ?? back} className="kn">{t.antwortAendern}</Link>, R];
      break;
    case "nur_rueckfrage":
      items = [R];
      break;
    case "it_klappt": // 2-11: "Ja, klappt" · "Nein, neuer Tag" (urgent: "Nein, neue Zeit")
      items = neu ? [
        <form key="k" action={klapptTask}>{hidden()}<Kn primary>{neu.ja}</Kn></form>,
        <Link key="n" href={neu.href} className="kn">{neu.neinLabel}</Link>,
      ] : [];
      break;
    case "it_lauf": // in Arbeit: "Fertig melden" · "Neuer Tag" · "Rückfrage"
      items = neu ? [<Link key="f" href={neu.fertigHref} className="kn h">{neu.fertig}</Link>, <Link key="n" href={neu.href} className="kn">{neu.tagLabel}</Link>, R] : [R];
      break;
    case "it_plan": // 2-14: „So machen“ · „Tage ändern“ · „Geht nicht früher“
      items = task ? [
        <form key="p" action={planTask}>{hidden()}<Kn primary>{task.t.soMachen}</Kn></form>,
        <button key="t" type="button" className="kn" onClick={() => setTf("tage")}>{task.t.tageAendern}</button>,
        <button key="n" type="button" className="kn" onClick={() => setTf("nichtfrueher")}>{task.t.nichtFrueher}</button>,
      ] : [];
      break;
    case "gf_lauf": // 2-21: „Wichtig“ / „Nicht mehr wichtig“ · „Früher nötig“ (only while it runs)
      items = task ? [
        <form key="w" action={importantTask}>{hidden()}<input type="hidden" name="on" value={task.important ? "0" : "1"} />
          <Kn primary={!task.important}>{task.important ? task.t.nichtWichtig : task.t.wichtig}</Kn></form>,
        ...(task.canEarlier ? [<button key="f" type="button" className="kn" onClick={() => setTf("frueher")}>{task.t.frueher}</button>] : []),
      ] : [];
      break;
    case "gf_frei": // 2-17 to 2-19: „Freigeben“ · „Freigeben, mit Zusatz“ · „Nicht freigeben“
      items = frei ? [
        <form key="f" action={releaseTask}>{hidden()}<Kn primary>{frei.t.freigeben}</Kn></form>,
        <button key="z" type="button" className="kn" onClick={() => setTf("fzusatz")}>{frei.t.mitZusatz}</button>,
        <button key="n" type="button" className="kn" onClick={() => setTf("fnein")}>{frei.t.nichtFrei}</button>,
      ] : [];
      break;
    case "it_spaet": // 2-13: "Neuer Tag" first, then "Fertig melden"
      items = neu ? [<Link key="n" href={neu.href} className="kn h">{neu.tagLabel}</Link>, <Link key="f" href={neu.fertigHref} className="kn">{neu.fertig}</Link>] : [];
      break;
  }
  return (
    <div className="t-unten wahl">
      <Buttons items={items} />
    </div>
  );
}
