// One onOffice appointment: time, type (notary appointments highlighted), subject (or "Privat"),
// participants, property. Used on the dashboard and in the team calendar.
import { Lock, MapPin, Scale } from "lucide-react";
import { isNotary, type Appointment } from "@/lib/onoffice/data";

export function AppointmentRow({
  a, people, estate, locale, t, right,
}: {
  a: Appointment;
  people?: Map<string, string>;
  estate?: string | null;
  locale: string;
  t: { allDay: string; private: string; cancelled: string };
  right?: React.ReactNode;
}) {
  const dl = locale === "de" ? "de-DE" : "en-GB";
  const time = (iso: string) => new Date(iso).toLocaleTimeString(dl, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const notary = isNotary(a);
  const cancelled = a.status === "canceled";
  return (
    <li className={"flex flex-wrap items-start gap-x-3 gap-y-1 py-2 text-sm " + (cancelled ? "opacity-50" : "")}>
      <span className="w-24 shrink-0 tabular-nums text-neutral-600">
        {a.all_day ? t.allDay : `${time(a.start_at)}${a.end_at ? `–${time(a.end_at)}` : ""}`}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          {a.type_label && (
            <span
              className={
                "inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium " +
                (notary ? "bg-brand text-white" : "bg-neutral-100 text-neutral-700")
              }
            >
              {notary && <Scale className="h-3 w-3" aria-hidden />}
              {a.type_label}
            </span>
          )}
          <span className={"font-medium " + (cancelled ? "line-through" : "")}>
            {a.private ? (
              <span className="inline-flex items-center gap-1 text-neutral-500">
                <Lock className="h-3.5 w-3.5" aria-hidden /> {t.private}
              </span>
            ) : (
              a.subject || "–"
            )}
          </span>
          {cancelled && <span className="text-xs text-red-700">{t.cancelled}</span>}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-neutral-500">
          {estate && <span>{estate}</span>}
          {a.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden /> {a.location}
            </span>
          )}
          {people && a.user_ids.length > 0 && <span>{a.user_ids.map((id) => people.get(id) ?? id).join(", ")}</span>}
        </p>
      </div>
      {right}
    </li>
  );
}
