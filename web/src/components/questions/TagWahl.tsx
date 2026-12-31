"use client";
// 2-06 / 2-07 (WICH-26.2): IT & KI chooses the day by which a task is done; for an urgent one the hour today.
// Working days only (Mon–Fri without holidays), from today on. "Dein Tag gilt als zugesagt" – the button says the day.
// 2-12 (T7, Teil B): the same calendar for a new day, with "Was ist der Grund?" – only with a reason, "Jetzt bis Dienstag".
import { useState } from "react";
import Link from "next/link";
import { commitTask, newDayTask } from "@/lib/questions/actions";
import { PendingButton } from "./PendingButton";

export type TagT = { titelTag: string; titelZeit: string; gilt: string; abbrechen: string; zusagen: string; zusagenZeit: string; erstTag: string; heuteBis: string; heute: string };
type Day = { day: string; iso: string; label: string; short: string; month?: string; today: boolean; off: boolean };

export type NeuT = { grund: string; grundPh: string; grundFehlt: string; tagFehlt: string; jetzt: string; jetztZeit: string };

export function TagWahl({ id, back, cancel, urgent, days, hours, head, t, neu }: {
  id: string; back: string; cancel: string; urgent: boolean; head: React.ReactNode;
  neu?: NeuT;                                    // set: a new day with a reason (2-12) instead of the first day
  days: Day[];                                   // the weeks as a grid, Monday first (off = not a working day or already past)
  hours: { iso: string; h: number; label?: string }[]; // urgent: the full hours still possible today (new time: also the next working day)
  t: TagT;
}) {
  const [pick, setPick] = useState<{ iso: string; label: string } | null>(null);
  const [fehl, setFehl] = useState("");
  return (
    <form action={neu ? newDayTask : commitTask} style={{ display: "contents" }}
      onSubmit={(e) => {
        if (!neu) return;
        if (!pick) { e.preventDefault(); setFehl(neu.tagFehlt); return; }
        if (!String(new FormData(e.currentTarget).get("grund") ?? "").trim()) {
          e.preventDefault();
          setFehl(neu.grundFehlt);
          e.currentTarget.querySelector("textarea")?.focus();
        }
      }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {pick && <input type="hidden" name="due" value={pick.iso} />}
      <div className={`t-inhalt z-${urgent ? "eilig" : "aufgabe"}`}>
        {head}
        {urgent ? (
          <>
            <p className="f-titel">{t.titelZeit}</p>
            <div className="chips">
              {hours.map((x) => {
                const label = x.label ?? t.heuteBis.replace("{h}", String(x.h));
                return (
                  <button key={x.iso} type="button" className={pick?.iso === x.iso ? "an" : ""} aria-pressed={pick?.iso === x.iso}
                    onClick={() => { setPick({ iso: x.iso, label }); setFehl(""); }}>{label}</button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <p className="f-titel">{t.titelTag}</p>
            <div className="kal" role="grid">
              {["Mo", "Di", "Mi", "Do", "Fr"].map((d) => <b key={d}>{d}</b>)}
              {days.map((d) => (
                <button key={d.day} type="button" disabled={d.off}
                  className={`${d.today ? " heute" : ""}${pick?.iso === d.iso ? " an" : ""}`.trim() || undefined}
                  aria-pressed={pick?.iso === d.iso} aria-label={d.label}
                  onClick={() => { setPick({ iso: d.iso, label: d.label }); setFehl(""); }}>
                  {d.short}{d.month && <small>{d.month}</small>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="t-unten">
        <div className="s-kopf"><b>{neu ? neu.grund : t.gilt}</b><Link href={cancel}>{t.abbrechen}</Link></div>
        {neu && <textarea name="grund" rows={2} className="feld" placeholder={neu.grundPh} onInput={() => setFehl("")} />}
        {fehl && <div className="fehl" role="alert">{fehl}</div>}
        {pick ? (
          <PendingButton className="kn h">
            {neu ? (urgent ? neu.jetztZeit.replace("{d}", pick.label.charAt(0).toLowerCase() + pick.label.slice(1)) : neu.jetzt.replace("{d}", pick.label)) : (urgent ? t.zusagenZeit : t.zusagen).replace("{d}", pick.label)}
          </PendingButton>
        ) : neu ? (
          <button type="submit" className="kn h">{t.erstTag}</button>
        ) : (
          <button type="button" className="kn h" disabled>{t.erstTag}</button>
        )}
      </div>
    </form>
  );
}
