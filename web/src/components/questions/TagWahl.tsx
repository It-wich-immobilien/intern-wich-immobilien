"use client";
// 2-06 / 2-07 (WICH-26.2): IT & KI chooses the day by which a task is done; for an urgent one the hour today.
// Working days only (Mon–Fri without holidays), from today on. "Dein Tag gilt als zugesagt" – the button says the day.
import { useState } from "react";
import Link from "next/link";
import { commitTask } from "@/lib/questions/actions";
import { PendingButton } from "./PendingButton";

export type TagT = { titelTag: string; titelZeit: string; gilt: string; abbrechen: string; zusagen: string; zusagenZeit: string; erstTag: string; heuteBis: string; heute: string };
type Day = { day: string; iso: string; label: string; short: string; month?: string; today: boolean; off: boolean };

export function TagWahl({ id, back, cancel, urgent, days, hours, head, t }: {
  id: string; back: string; cancel: string; urgent: boolean; head: React.ReactNode;
  days: Day[];                                   // the weeks as a grid, Monday first (off = not a working day or already past)
  hours: { iso: string; h: number }[];           // urgent: the full hours still possible today
  t: TagT;
}) {
  const [pick, setPick] = useState<{ iso: string; label: string } | null>(null);
  return (
    <form action={commitTask} style={{ display: "contents" }}>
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
                const label = t.heuteBis.replace("{h}", String(x.h));
                return (
                  <button key={x.iso} type="button" className={pick?.iso === x.iso ? "an" : ""} aria-pressed={pick?.iso === x.iso}
                    onClick={() => setPick({ iso: x.iso, label })}>{label}</button>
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
                  onClick={() => setPick({ iso: d.iso, label: d.label })}>
                  {d.short}{d.month && <small>{d.month}</small>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="t-unten">
        <div className="s-kopf"><b>{t.gilt}</b><Link href={cancel}>{t.abbrechen}</Link></div>
        {pick ? (
          <PendingButton className="kn h">{(urgent ? t.zusagenZeit : t.zusagen).replace("{d}", pick.label)}</PendingButton>
        ) : (
          <button type="button" className="kn h" disabled>{t.erstTag}</button>
        )}
      </div>
    </form>
  );
}
