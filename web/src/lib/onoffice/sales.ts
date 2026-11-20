// Data for the Vertrieb dashboard (WICH-3.5), live from onOffice, read only, kept 5 minutes in memory.
// Everyone sees the whole team; "mine" is marked (Betreuer / responsible / who did it = my onOffice user).
// No customer names here – only properties, types of activity and colleagues. Customer details stay on the
// property page (where every look is logged).
import { cached } from "./client";
import { readDropping } from "./estate";
import { str } from "./estateExtra";

export type Activity = { id: string; date: string; kind: string; type: string; user: string; estateIds: string[] };
export type OpenTask = { id: string; subject: string; status: string; prio: string; deadline: string; responsible: string; estateIds: string[] };

const isoDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const idsOf = (v: unknown) =>
  str(v)
    .split(/[,|\s]+/)
    .filter((x) => /^\d+$/.test(x));

// All Maklerbuch entries of the last `days` days (all properties), newest first – max. 2000
export function recentActivity(days: number): Promise<Activity[]> {
  return cached(
    `sales:activity:${days}`,
    async () => {
      const since = isoDay(new Date(Date.now() - days * 86400000));
      const out: Activity[] = [];
      for (let offset = 0; offset < 2000; offset += 500) {
        const { d } = await readDropping("agentslog", ["Datum", "Aktionsart", "Aktionstyp", "Benutzer", "Objekt_nr"], {
          filter: { Datum: [{ op: ">=", val: `${since} 00:00:00` }] },
          listlimit: 500,
          listoffset: offset,
          sortby: "Datum",
          sortorder: "DESC",
        });
        const recs = d.records ?? [];
        for (const r of recs) {
          const e = (r.elements ?? {}) as Record<string, unknown>;
          out.push({ id: String(r.id ?? ""), date: str(e.Datum), kind: str(e.Aktionsart), type: str(e.Aktionstyp), user: str(e.Benutzer), estateIds: idsOf(e.Objekt_nr) });
        }
        if (recs.length < 500) break;
      }
      return out;
    },
    5 * 60_000,
  );
}

// Open onOffice tasks (not done), sorted by deadline
export function openTasks(): Promise<OpenTask[]> {
  return cached(
    "sales:tasks",
    async () => {
      const { d } = await readDropping("task", ["Betreff", "Status", "Prio", "Deadline", "Verantwortung", "Verantwortung_Gruppe", "erledigt", "relatedEstateId"], {
        listlimit: 500,
        formatoutput: true,
        outputlanguage: "DEU",
      });
      return (d.records ?? [])
        .map((r) => {
          const e = (r.elements ?? {}) as Record<string, unknown>;
          return {
            id: String(r.id ?? ""),
            subject: str(e.Betreff),
            status: str(e.Status),
            prio: str(e.Prio),
            deadline: str(e.Deadline).replace(/^0000.*/, ""),
            responsible: [str(e.Verantwortung), str(e.Verantwortung_Gruppe)].filter(Boolean).join(" · "),
            estateIds: idsOf(e.relatedEstateId),
            done: /^(1|ja|true)$/i.test(str(e.erledigt)) || /erledigt|abgeschlossen/i.test(str(e.Status)),
          };
        })
        .filter((x) => !x.done)
        .map(({ done: _done, ...x }) => x)
        .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"));
    },
    5 * 60_000,
  );
}

// Is this onOffice text (user name / username in a field) me?
export const isMe = (value: string, me: { username: string | null; name: string | null } | null) => {
  if (!me || !value) return false;
  const v = value.toLowerCase();
  return [me.username, me.name, me.name?.split(" ").reverse().join(", ")].some((x) => x && v.includes(x.toLowerCase()));
};
