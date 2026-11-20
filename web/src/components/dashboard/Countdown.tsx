"use client";
// Live countdown: "in 2 Tagen 4 Std." / "in 35 Min." / "heute" / "seit 3 Tagen überfällig".
// allDay = only a date (task deadline) → counts in days; with a time (e.g. notary appointment from onOffice)
// → days, hours, minutes. Updates every minute.
import { useEffect, useState } from "react";

export type CountdownText = {
  today: string; tomorrow: string; inDays: string; inTime: string; overdue: string; overdueDays: string; now: string; running: string;
  d: string; h: string; m: string;
};

function berlinDayStart(d: Date) {
  // midnight in Berlin as a timestamp (good enough for counting days)
  const s = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  return new Date(`${s}T00:00:00`).getTime();
}

// end: for appointments – between start and end it shows "läuft jetzt" (with a pulsing dot)
export function Countdown({ target, end, allDay, t }: { target: string; end?: string | null; allDay: boolean; t: CountdownText }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  if (now == null) return <span className="text-neutral-400">…</span>;

  if (allDay) {
    const days = Math.round((new Date(`${target}T00:00:00`).getTime() - berlinDayStart(new Date(now))) / 86_400_000);
    if (days < 0) return <span className="font-medium text-red-700">{t.overdueDays.replace("{n}", String(-days))}</span>;
    if (days === 0) return <span className="font-medium text-amber-800">{t.today}</span>;
    if (days === 1) return <span>{t.tomorrow}</span>;
    return <span>{t.inDays.replace("{n}", String(days))}</span>;
  }

  let ms = new Date(target).getTime() - now;
  if (ms < 0 && end && new Date(end).getTime() > now)
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-green-700">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-green-600" />
        </span>
        {t.running}
      </span>
    );
  if (ms < 0) return <span className="text-neutral-400">{t.overdue}</span>;
  if (ms < 60_000) return <span className="font-medium text-amber-800">{t.now}</span>;
  const d = Math.floor(ms / 86_400_000);
  ms -= d * 86_400_000;
  const h = Math.floor(ms / 3_600_000);
  ms -= h * 3_600_000;
  const m = Math.floor(ms / 60_000);
  const parts = d ? `${d} ${t.d} ${h} ${t.h}` : h ? `${h} ${t.h} ${m} ${t.m}` : `${m} ${t.m}`;
  return <span className={d === 0 ? "font-medium text-amber-800" : ""}>{t.inTime.replace("{t}", parts)}</span>;
}
