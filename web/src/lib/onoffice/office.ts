// Data for the Backoffice and Marketing dashboards (WICH-3.5), live from onOffice, read only.
// Not stored in our database: read for all properties in a few calls and kept 10 minutes in memory
// (statistics 30 minutes). No customer data – only property fields, pictures and counts.
//
// Which fields are used is found in the onOffice field configuration by their label, so Wich's own
// fields (e.g. the "CL …" checklist) are found without hard-coding their internal names:
//  • Unterlagen-Checkliste: label starts with "CL " or the box is called "…Checkliste…"
//  • Auftrag von / bis, Energieausweis gültig bis, Verkauft am / Notartermin
//  • Texts: Objektbeschreibung, Lage, Ausstattung (the normal ones, not the "(Portale)" copies)
import { GET, cached, onoffice, onofficeMany } from "./client";
import { checklistDone, estateFields, plain, readDropping, type EstateField } from "./estate";
import { str } from "./estateExtra";

export type OfficeEstate = {
  id: string;
  checklist: { label: string; done: boolean }[];
  auftragVon: string | null; // YYYY-MM-DD
  auftragBis: string | null;
  energyUntil: string | null;
  soldOn: string | null;
  texts: { label: string; length: number }[];
  homepage: boolean | null;
};

// "26.04.2027", "2027-04-26", "2027-04-26 00:00:00" → "2027-04-26"
export function toDay(v: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (iso && iso[1] !== "0000") return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(v);
  if (de) return `${de[3]}-${de[2].padStart(2, "0")}-${de[1].padStart(2, "0")}`;
  return null;
}

async function fieldPlan() {
  const fields = await estateFields();
  const all = Object.entries(fields);
  const byLabel = (re: RegExp) => all.find(([, f]) => re.test(f.label))?.[0] ?? null;
  const checklist = all.filter(([, f]) => /^CL\s/.test(f.label) || /checkliste/i.test(f.table)).map(([n, f]) => ({ name: n, label: f.label.replace(/^CL\s+/, "") }));
  const textNames = ["objektbeschreibung", "lage", "ausstatt_beschr"].filter((n) => fields[n]);
  return {
    checklist,
    auftragVon: byLabel(/^auftrag von/i),
    auftragBis: byLabel(/^auftrag bis/i),
    energyUntil: byLabel(/energieausweis.*g(ü|ue)ltig/i),
    soldOn: byLabel(/verkauft am|notartermin/i),
    texts: textNames.map((n) => ({ name: n, label: fields[n].label })),
    homepage: fields.veroeffentlichen ? "veroeffentlichen" : null,
  };
}

// All properties with these fields (2 calls for ~800 properties)
export function officeEstates(): Promise<Map<string, OfficeEstate>> {
  return cached(
    "office:estates",
    async () => {
      const plan = await fieldPlan();
      const names = [
        "Id",
        ...plan.checklist.map((c) => c.name),
        ...plan.texts.map((t) => t.name),
        ...[plan.auftragVon, plan.auftragBis, plan.energyUntil, plan.soldOn, plan.homepage].filter((x): x is string => !!x),
      ];
      const out = new Map<string, OfficeEstate>();
      for (let offset = 0; offset < 20000; offset += 500) {
        const { d } = await readDropping("estate", names, { listlimit: 500, listoffset: offset, formatoutput: true, outputlanguage: "DEU" });
        const recs = d.records ?? [];
        for (const r of recs) {
          const e = (r.elements ?? {}) as Record<string, unknown>;
          const id = String(e.Id ?? r.id);
          const get = (n: string | null) => (n ? plain(str(e[n])) : "");
          out.set(id, {
            id,
            checklist: plan.checklist
              .filter((c) => c.name in e)
              .map((c) => {
                const value = get(c.name);
                const f: EstateField = { name: c.name, label: c.label, value, kind: /^(ja|nein)$/i.test(value) ? "bool" : "value", on: /^ja$/i.test(value), empty: !value };
                return { label: c.label, done: checklistDone(f) };
              }),
            auftragVon: toDay(get(plan.auftragVon)),
            auftragBis: toDay(get(plan.auftragBis)),
            energyUntil: toDay(get(plan.energyUntil)),
            soldOn: toDay(get(plan.soldOn)),
            texts: plan.texts.map((t) => ({ label: t.label, length: get(t.name).length })),
            homepage: plan.homepage ? /^(ja|1|true)$/i.test(get(plan.homepage)) : null,
          });
        }
        if (recs.length < 500) break;
      }
      return out;
    },
    10 * 60_000,
  );
}

// Number of photos per property (published pictures: Titelbild + Fotos), for the given properties
export function photoCounts(ids: string[]): Promise<Map<string, number>> {
  const key = [...ids].sort().join(",");
  return cached(
    `office:photos:${key.length > 200 ? key.length + key.slice(0, 200) : key}`,
    async () => {
      const counts = new Map<string, number>(ids.map((id) => [id, 0]));
      for (let i = 0; i < ids.length; i += 100) {
        const d = await onoffice(GET, "estatepictures", { estateids: ids.slice(i, i + 100).map(Number), categories: ["Titelbild", "Foto", "Foto_gross"], size: "100x75" });
        const take = (x: unknown) => {
          if (!x || typeof x !== "object") return;
          const f = x as { estateid?: unknown; url?: unknown };
          if (f.url && f.estateid != null) counts.set(String(f.estateid), (counts.get(String(f.estateid)) ?? 0) + 1);
        };
        for (const r of d.records ?? []) {
          const el = r.elements as unknown;
          if (Array.isArray(el)) el.forEach(take);
          else if (el && typeof el === "object") {
            take(el);
            for (const v of Object.values(el)) if (Array.isArray(v)) v.forEach(take);
          }
        }
      }
      return counts;
    },
    10 * 60_000,
  );
}

// Portal inquiries + activity totals per property from the onOffice "Statistik" widgets (only for the given ones)
export type EstateStatSum = { inquiries: number | null; activities: number | null };
export function statSums(ids: string[]): Promise<Map<string, EstateStatSum>> {
  const key = [...ids].sort().join(",");
  return cached(
    `office:stats:${key.length > 200 ? key.length + key.slice(0, 200) : key}`,
    async () => {
      const res = await onofficeMany(ids.map((id) => ({ actionid: GET, resourcetype: "estateStatistics", parameters: { estateId: Number(id), language: "DEU" } })));
      const out = new Map<string, EstateStatSum>();
      const n = (v: unknown) => {
        const x = Number(String(v ?? "").replace(/[^\d-]/g, ""));
        return Number.isFinite(x) ? x : 0;
      };
      res.forEach((r, i) => {
        if (!("data" in r)) return;
        let inquiries: number | null = null;
        let activities: number | null = null;
        for (const rec of r.data.records ?? []) {
          const e = (rec.elements ?? {}) as Record<string, unknown>;
          const rows = (Array.isArray(e.rows) ? e.rows : []) as { value?: unknown }[];
          const total = e.showSumRow ? n(e.sumValue) : rows.reduce((s, x) => s + n(x.value), 0);
          const title = str(e.title);
          if (/portal|anfrage/i.test(title)) inquiries = (inquiries ?? 0) + total;
          else if (/aktivit/i.test(title)) activities = (activities ?? 0) + total;
        }
        out.set(ids[i], { inquiries, activities });
      });
      return out;
    },
    30 * 60_000,
  );
}
