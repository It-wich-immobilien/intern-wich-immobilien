// /kalender – team calendar from onOffice (copy, refreshed every 15 min): the next 14 days, day by day.
// Filters: person (onOffice user) and type of appointment. Private appointments of others only show "Privat".
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { APPOINTMENT_FIELDS, onofficeIdOf, onofficeState, onofficeUsers, type Appointment } from "@/lib/onoffice/data";
import { AppointmentRow } from "@/components/onoffice/AppointmentRow";
import { SyncNote } from "@/components/onoffice/SyncNote";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ person?: string; art?: string; tage?: string }> }) {
  const { t, locale } = await getMessages();
  const to = t.onoffice;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const p = await searchParams;
  const [state, users, myId] = await Promise.all([onofficeState(), onofficeUsers(), onofficeIdOf(viewer.id)]);
  const person = p.person === "alle" ? "" : (p.person ?? myId ?? "");
  const days = [7, 14, 30].includes(Number(p.tage)) ? Number(p.tage) : 14;
  const art = (p.art ?? "").slice(0, 80);

  const supabase = await createClient();
  const start = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) + "T00:00:00");
  let q = supabase
    .from("onoffice_appointments")
    .select(APPOINTMENT_FIELDS)
    .gte("start_at", start.toISOString())
    .lt("start_at", new Date(start.getTime() + days * 86400000).toISOString())
    .order("start_at")
    .limit(1000);
  if (person) q = q.contains("user_ids", [person]);
  if (art) q = q.eq("type_label", art);
  const [{ data }, { data: typeRows }] = await Promise.all([
    q,
    supabase.from("onoffice_appointments").select("type_label").not("type_label", "is", null).limit(2000),
  ]);
  const list = (data ?? []) as Appointment[];
  const types = [...new Set(((typeRows ?? []) as { type_label: string }[]).map((r) => r.type_label))].sort();
  const people = new Map(users.map((u) => [u.id, u.name ?? u.username ?? u.id]));

  // estate titles for the listed appointments
  const estateIds = [...new Set(list.map((a) => a.estate_id).filter(Boolean))] as string[];
  const { data: estates } = estateIds.length
    ? await supabase.from("onoffice_estates").select("id, objektnr, title").in("id", estateIds)
    : { data: [] };
  const estateName = new Map(((estates ?? []) as { id: string; objektnr: string | null; title: string | null }[]).map((e) => [e.id, [e.objektnr, e.title].filter(Boolean).join(" · ")]));

  const dl = locale === "de" ? "de-DE" : "en-GB";
  const dayKey = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const byDay = new Map<string, Appointment[]>();
  for (const a of list) byDay.set(dayKey(a.start_at), [...(byDay.get(dayKey(a.start_at)) ?? []), a]);
  const todayKey = dayKey(new Date().toISOString());

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <CalendarDays className="h-6 w-6 text-brand" aria-hidden /> {to.calendarTitle}
        </h1>
        <p className="text-sm text-neutral-600">{to.calendarIntro}</p>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-2 p-3">
        <label className="text-xs text-neutral-500">
          {to.person}
          <select name="person" defaultValue={person || "alle"} className="field mt-1 block py-1.5">
            <option value="alle">{to.everyone}</option>
            {users.filter((u) => u.active).map((u) => (
              <option key={u.id} value={u.id}>
                {u.name ?? u.username}
                {u.id === myId ? ` (${to.me})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {to.type}
          <select name="art" defaultValue={art} className="field mt-1 block py-1.5">
            <option value="">{to.allTypes}</option>
            {types.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-500">
          {to.period}
          <select name="tage" defaultValue={String(days)} className="field mt-1 block py-1.5">
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {to.days.replace("{n}", String(n))}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          {to.filter}
        </button>
        {!myId && <p className="w-full text-xs text-amber-800">{to.notLinked}</p>}
      </form>

      {list.length === 0 ? (
        <p className="card p-6 text-sm text-neutral-500">{to.noAppointments}</p>
      ) : (
        <div className="space-y-4">
          {[...byDay].map(([d, items]) => (
            <section key={d} className="card p-4 md:p-5">
              <h2 className={"font-semibold " + (d === todayKey ? "text-brand" : "")}>
                {new Date(`${d}T12:00:00`).toLocaleDateString(dl, { weekday: "long", day: "numeric", month: "long" })}
                {d === todayKey && <span className="ml-2 text-xs font-normal">({t.today.todayLabel})</span>}
              </h2>
              <ul className="mt-1 divide-y divide-neutral-100">
                {items.map((a) => (
                  <AppointmentRow key={a.id} a={a} people={people} estate={a.estate_id ? estateName.get(a.estate_id) : null} locale={locale} t={to} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <SyncNote state={state} t={to} locale={locale} />
      <p className="text-xs text-neutral-400">
        <Link href="/objekte" className="underline">
          {to.estatesTitle}
        </Link>
      </p>
    </div>
  );
}
