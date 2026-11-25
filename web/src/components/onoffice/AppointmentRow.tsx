// One onOffice appointment as a row: coloured bar by type, time, subject (or "Privat"),
// type chip (only if the subject doesn't already say it), place, property, participants.
import { Lock, MapPin, Scale } from "lucide-react";
import type { Appointment } from "@/lib/onoffice/data";
import { shortPlace, showTypeChip, timeOf, toneOf } from "@/lib/onoffice/style";

export function AppointmentRow({
  a, people, estate, locale, t, right, compact = false,
}: {
  a: Appointment;
  people?: Map<string, string>;
  estate?: string | null;
  locale: string;
  t: { allDay: string; private: string; cancelled: string };
  right?: React.ReactNode;
  compact?: boolean;
}) {
  const tone = toneOf(a);
  const cancelled = a.status === "canceled";
  const place = shortPlace(a.location);
  return (
    <li className={"relative flex items-start gap-3 py-2.5 pl-3 text-sm " + (cancelled ? "opacity-50" : "")}>
      <span className={`absolute inset-y-2 left-0 w-1 rounded-full ${tone.bar}`} aria-hidden />
      <span className="w-[5.5rem] shrink-0 pt-0.5 text-[13px] font-medium tabular-nums text-neutral-700">
        {a.all_day ? t.allDay : `${timeOf(a.start_at, locale)}${a.end_at ? `–${timeOf(a.end_at, locale)}` : ""}`}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {showTypeChip(a) && !a.private && (
            <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${tone.chip}`}>
              {tone.key === "notary" && <Scale className="h-3 w-3" aria-hidden />}
              {a.type_label}
            </span>
          )}
          <span className={"font-medium " + (cancelled ? "line-through" : "")}>
            {a.private ? (
              <span className="inline-flex items-center gap-1 text-neutral-500">
                <Lock className="h-3.5 w-3.5" aria-hidden /> {t.private}
              </span>
            ) : (
              a.subject || a.type_label || "–"
            )}
          </span>
          {cancelled && <span className="text-xs text-red-700">{t.cancelled}</span>}
        </p>
        {!compact && (place || estate || (people && a.user_ids.length > 0)) && (
          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-neutral-500">
            {place && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden /> {place}
              </span>
            )}
            {estate && <span>{estate}</span>}
            {people && a.user_ids.length > 0 && <span>{a.user_ids.map((id) => people.get(id) ?? id).join(", ")}</span>}
          </p>
        )}
      </div>
      {right && <span className="shrink-0 pt-0.5 text-xs">{right}</span>}
    </li>
  );
}
