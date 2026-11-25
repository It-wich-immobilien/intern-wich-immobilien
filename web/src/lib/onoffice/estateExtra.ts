// Everything else about one property, read live from onOffice (read only, nothing is stored in our database):
// - Beteiligte: Eigentümer, Käufer, Mieter, Ansprechpartner (relations estate → address)
// - Verknüpfte Objekte: Einheiten / Hauptobjekt (multi-property module)
// - Interessenten (+ letzte Aktivität aus dem Maklerbuch, Kaufpreisangebot) and Suchkunden (Immomatching)
// - Maklerbuch (agentslog) incl. one entry in full (email text, attachments)
// - Aufgaben (tasks), Termine (all appointments linked to the property), Statistik, Dateien (intern + extern)
// Contains customer data → only for signed-in team members (aal2), every look is logged (0028), never sent to AI.
// Each read is kept for 90 seconds in the server memory (cached) so tab switches don't ask onOffice again.
import { GET, cached, onoffice, onofficeMany } from "./client";
import { readDropping } from "./estate";
import type { Appointment } from "./data";

const URN = "urn:onoffice-de-ns:smart:2.5:relationTypes:";
export const ROLES = ["owner", "buyer", "renter", "contactPerson"] as const;
export type Role = (typeof ROLES)[number];

export type Person = { id: number; name: string; company: string; place: string; phone: string; mobile: string; email: string };

export const str = (v: unknown): string => {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(str).filter(Boolean).join(", ");
  if (typeof v === "object") return Object.values(v as object).map(str).filter(Boolean).join(", ");
  return String(v).trim();
};

// HTML (emails, task comments) → readable plain text. Never rendered as HTML.
export function toText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// IDs on the other side of a relation (from = "parent": we give the parent, get children – and the other way round)
async function relatedIds(relationtype: string, id: number, from: "parent" | "child"): Promise<number[]> {
  const d = await onoffice(GET, "idsfromrelation", { relationtype, ...(from === "parent" ? { parentids: [id] } : { childids: [id] }) });
  const ids = new Set<number>();
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach((v) => (typeof v === "number" || /^\d+$/.test(String(v)) ? ids.add(Number(v)) : walk(v)));
    else if (x && typeof x === "object") Object.values(x).forEach(walk);
  };
  for (const r of d.records ?? []) walk(r.elements);
  ids.delete(id);
  return [...ids];
}
const safe = <T>(what: string, p: Promise<T>, fallback: T) =>
  p.catch((err) => {
    console.warn(`[onOffice] ${what}:`, err instanceof Error ? err.message : err);
    return fallback;
  });

// ---------- Addresses ----------
const ADDRESS_FIELDS = ["Anrede", "Titel", "Vorname", "Name", "Zusatz1", "Strasse", "Plz", "Ort", "defaultphone", "mobile", "defaultemail", "KdNr"];

function toPerson(id: number, e: Record<string, unknown>): Person {
  const name = [str(e.Titel), str(e.Vorname), str(e.Name)].filter(Boolean).join(" ");
  return {
    id,
    name: name || str(e.Zusatz1) || `#${id}`,
    company: name ? str(e.Zusatz1) : "",
    place: [str(e.Strasse), [str(e.Plz), str(e.Ort)].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    phone: str(e.defaultphone),
    mobile: str(e.mobile),
    email: str(e.defaultemail),
  };
}

export async function readPeople(ids: number[]): Promise<Map<number, Person>> {
  const out = new Map<number, Person>();
  const want = [...new Set(ids)].filter((x) => x > 0);
  for (let i = 0; i < want.length; i += 200) {
    const part = want.slice(i, i + 200);
    const { d } = await cached(`addr:${part.join(",")}`, () =>
      readDropping("address", ADDRESS_FIELDS, { recordids: part, listlimit: 200, formatoutput: true, outputlanguage: "DEU" }),
    );
    for (const r of d.records ?? []) {
      const e = (r.elements ?? {}) as Record<string, unknown>;
      const id = Number(r.id ?? e.id);
      out.set(id, toPerson(id, e));
    }
  }
  return out;
}

// ---------- Beteiligte ----------
export function estateParties(estateId: string): Promise<{ role: Role; people: Person[] }[]> {
  return cached(`parties:${estateId}`, async () => {
    const id = Number(estateId);
    const lists = await Promise.all(ROLES.map((role) => safe(`Beziehung ${role}`, relatedIds(`${URN}estate:address:${role}`, id, "parent"), [] as number[])));
    const people = await readPeople(lists.flat());
    return ROLES.map((role, i) => ({ role, people: lists[i].map((x) => people.get(x)).filter((p): p is Person => !!p) })).filter((x) => x.people.length);
  });
}

// ---------- Verknüpfte Objekte (Einheiten / Hauptobjekt) ----------
export function estateLinked(estateId: string): Promise<{ units: number[]; parents: number[] }> {
  return cached(`linked:${estateId}`, async () => {
    const id = Number(estateId);
    const [units, parents] = await Promise.all([
      safe("Einheiten", relatedIds(`${URN}estate:estateUnit`, id, "parent"), [] as number[]),
      safe("Hauptobjekt", relatedIds(`${URN}estate:estateUnit`, id, "child"), [] as number[]),
    ]);
    return { units, parents };
  });
}

// ---------- Maklerbuch ----------
export type LogEntry = {
  id: string;
  date: string;
  kind: string;
  type: string;
  user: string;
  note: string;
  features: string;
  reason: string;
  duration: string;
  addressIds: number[];
  people: Person[];
};

const LOG_FIELDS = ["Datum", "Aktionsart", "Aktionstyp", "Benutzer", "Bemerkung", "Adress_nr", "merkmal", "Aktionsmerkmale", "Absagegrund", "dauer", "HerkunftKontakt"];
const ids = (v: unknown) =>
  str(v)
    .split(/[,|\s]+/)
    .filter((x) => /^\d+$/.test(x))
    .map(Number);

// onOffice sometimes returns internal codes instead of text ("|indMulti2290Select6074|") → leave those out
const cleanFeatures = (...vals: unknown[]) =>
  vals
    .flatMap((v) => str(v).split(/[|,]/))
    .map((x) => x.trim())
    .filter((x) => x && !/^ind(Multi|Single)\d+Select\d+$/i.test(x))
    .join(" · ");

function toEntry(id: string, e: Record<string, unknown>, people: Map<number, Person>): LogEntry {
  const addressIds = ids(e.Adress_nr);
  return {
    id,
    date: str(e.Datum),
    kind: str(e.Aktionsart),
    type: str(e.Aktionstyp),
    user: str(e.Benutzer),
    note: str(e.Bemerkung),
    features: cleanFeatures(e.merkmal, e.Aktionsmerkmale, e.HerkunftKontakt),
    reason: str(e.Absagegrund),
    duration: str(e.dauer),
    addressIds,
    people: addressIds.map((a) => people.get(a)).filter((p): p is Person => !!p),
  };
}

export function estateLog(estateId: string): Promise<{ entries: LogEntry[]; total: number }> {
  return cached(`log:${estateId}`, async () => {
    const { d } = await readDropping("agentslog", LOG_FIELDS, { estateid: [Number(estateId)], listlimit: 500, sortby: "Datum", sortorder: "DESC" });
    const rows = (d.records ?? []).map((r) => ({ id: String(r.id ?? ""), e: (r.elements ?? {}) as Record<string, unknown> }));
    const people = await safe("Maklerbuch-Kontakte", readPeople(rows.flatMap((r) => ids(r.e.Adress_nr))), new Map<number, Person>());
    return { entries: rows.map(({ id, e }) => toEntry(id, e, people)), total: Number(d.meta?.cntabsolute ?? rows.length) };
  });
}

export type LogDetail = LogEntry & {
  created: string;
  edited: string;
  editor: string;
  level: string;
  cost: string;
  offeredFor: string;
  mailDate: string;
  mail: string;
  attachments: number[];
};
const DETAIL_FIELDS = [...LOG_FIELDS, "created", "Datum_bearb", "Benutzer_bearb", "Beratungsebene", "Kosten", "Angeboten_fuer", "mailDate"];

export async function estateLogEntry(estateId: string, entryId: string): Promise<LogDetail | null> {
  return cached(`logentry:${estateId}:${entryId}`, async () => {
    const base = { estateid: [Number(estateId)], fullmail: true };
    let res: Awaited<ReturnType<typeof readDropping>>;
    try {
      res = await readDropping("agentslog", DETAIL_FIELDS, { ...base, filter: { Nr: [{ op: "=", val: Number(entryId) }] }, listlimit: 5 });
      if (!(res.d.records ?? []).some((r) => String(r.id) === entryId)) throw new Error("not in filtered answer");
    } catch {
      res = await readDropping("agentslog", DETAIL_FIELDS, { ...base, listlimit: 500, sortby: "Datum", sortorder: "DESC" });
    }
    const r = (res.d.records ?? []).find((x) => String(x.id) === entryId);
    if (!r) return null;
    const e = (r.elements ?? {}) as Record<string, unknown>;
    const [people, attachments] = await Promise.all([
      safe("Eintrag-Kontakte", readPeople(ids(e.Adress_nr)), new Map<number, Person>()),
      safe("Anhänge", relatedIds(`${URN}agentsLog:file:attachment`, Number(entryId), "parent"), [] as number[]),
    ]);
    const rawMail = r.mailbody ?? e.mailbody;
    return {
      ...toEntry(entryId, e, people),
      created: str(e.created),
      edited: str(e.Datum_bearb),
      editor: str(e.Benutzer_bearb),
      level: str(e.Beratungsebene),
      cost: str(e.Kosten),
      offeredFor: str(e.Angeboten_fuer),
      mailDate: str(e.mailDate),
      mail: rawMail ? toText(str(rawMail)) : "",
      attachments,
    };
  }, 30_000);
}

// ---------- Interessenten + Suchkunden ----------
export type Interested = Person & { last: LogEntry | null; contacts: number; offer: string };

export function estateInterested(estateId: string): Promise<Interested[]> {
  return cached(`interested:${estateId}`, async () => {
    const all = await relatedIds(`${URN}estate:address:interested`, Number(estateId), "parent");
    const list = all.slice(0, 400);
    const [people, log, offers] = await Promise.all([
      readPeople(list),
      safe("Maklerbuch für Interessenten", estateLog(estateId), { entries: [] as LogEntry[], total: 0 }),
      safe(
        "Kaufpreisangebote",
        onofficeMany(list.slice(0, 100).map((a) => ({ actionid: GET, resourcetype: "priceOffer", parameters: { estateId: Number(estateId), addressId: a } }))),
        [],
      ),
    ]);
    const offerOf = new Map<number, string>();
    offers.forEach((o, i) => {
      if ("data" in o) {
        const v = str((o.data.records?.[0]?.elements as Record<string, unknown> | undefined)?.priceOffer);
        if (v && !/^0([.,]0+)?(\s*€)?$/.test(v)) offerOf.set(list[i], v);
      }
    });
    return list
      .map((a): Interested | null => {
        const p = people.get(a);
        if (!p) return null;
        const mine = log.entries.filter((e) => e.addressIds.includes(a)); // newest first
        return { ...p, last: mine[0] ?? null, contacts: mine.length, offer: offerOf.get(a) ?? "" };
      })
      .filter((x): x is Interested => !!x);
  });
}

// Suitable buyers/tenants from the search profiles in onOffice (Immomatching) – based on place, type and price
export function estateSuitors(estateId: string, e: { zip: string | null; city: string | null; price: number | null; rent: number | null; vermarktungsart: string | null }): Promise<Person[]> {
  return cached(`suitors:${estateId}`, async () => {
    const estatedata: Record<string, unknown> = {};
    if (e.zip) estatedata.plz = e.zip;
    if (e.city) estatedata.ort = e.city.split("/")[0].trim();
    if (e.vermarktungsart === "Miete" ? e.rent : e.price) estatedata[e.vermarktungsart === "Miete" ? "kaltmiete" : "kaufpreis"] = e.vermarktungsart === "Miete" ? e.rent : e.price;
    if (!Object.keys(estatedata).length) return [];
    const d = await onoffice(GET, "qualifiedsuitors", { estatedata });
    const found = new Set<number>();
    for (const r of d.records ?? []) {
      const el = (r.elements ?? {}) as Record<string, unknown>;
      const n = Number(el.id ?? r.id);
      if (n > 0) found.add(n);
      if (Array.isArray(el)) el.forEach((x) => Number(x) > 0 && found.add(Number(x)));
    }
    const nums = [...found].slice(0, 300);
    if (!nums.length) return [];
    // The answer gives customer numbers (KdNr) → look them up; if that field filter isn't accepted, try them as record IDs
    try {
      const { d: a } = await readDropping("address", ADDRESS_FIELDS, { filter: { KdNr: [{ op: "in", val: nums }] }, listlimit: 300, formatoutput: true, outputlanguage: "DEU" });
      const list = (a.records ?? []).map((r) => toPerson(Number(r.id), (r.elements ?? {}) as Record<string, unknown>));
      if (list.length) return list;
    } catch (err) {
      console.warn("[onOffice] Suchkunden über KdNr:", err instanceof Error ? err.message : err);
    }
    return [...(await readPeople(nums)).values()];
  });
}

// ---------- Aufgaben ----------
export type Task = {
  id: string;
  subject: string;
  text: string;
  status: string;
  prio: string;
  type: string;
  responsible: string;
  editor: string;
  createdBy: string;
  created: string;
  start: string;
  deadline: string;
  done: boolean;
  comments: string;
};
const TASK_FIELDS = ["Betreff", "Aufgabe", "Status", "Prio", "Art", "Verantwortung", "Verantwortung_Gruppe", "Bearbeiter", "von", "Eintragsdatum", "Beginnt_am", "Deadline", "Deadline_Zeit", "erledigt", "Stand", "Kommentar"];

export function estateTasks(estateId: string): Promise<Task[]> {
  return cached(`tasks:${estateId}`, async () => {
    const { d } = await readDropping("task", TASK_FIELDS, { relatedEstateId: Number(estateId), listlimit: 500, formatoutput: true, outputlanguage: "DEU" });
    return (d.records ?? [])
      .map((r) => {
        const e = (r.elements ?? {}) as Record<string, unknown>;
        const status = str(e.Status);
        return {
          id: String(r.id ?? ""),
          subject: str(e.Betreff),
          text: toText(str(e.Aufgabe)),
          status,
          prio: str(e.Prio),
          type: str(e.Art),
          responsible: [str(e.Verantwortung), str(e.Verantwortung_Gruppe)].filter(Boolean).join(" · "),
          editor: str(e.Bearbeiter),
          createdBy: str(e.von),
          created: str(e.Eintragsdatum),
          start: str(e.Beginnt_am),
          deadline: [str(e.Deadline), str(e.Deadline_Zeit)].filter((x) => x && !/^0000|^00:00/.test(x)).join(" "),
          done: /^(1|ja|true)$/i.test(str(e.erledigt)) || /erledigt|abgeschlossen/i.test(status),
          comments: toText(str(e.Kommentar)),
        };
      })
      .sort((a, b) => Number(a.done) - Number(b.done) || b.created.localeCompare(a.created));
  });
}

// ---------- Termine: ALL appointments linked to the property (not just our 7/30-day copy) ----------
export function estateAppointments(estateId: string): Promise<Appointment[]> {
  return cached(`appts:${estateId}`, async () => {
    const all = await relatedIds(`${URN}calendar:estate`, Number(estateId), "child");
    const newest = all.sort((a, b) => b - a).slice(0, 150);
    const res = await onofficeMany(
      newest.map((a) => ({
        actionid: GET,
        resourcetype: "appointmentList",
        resourceid: String(a),
        parameters: { data: ["id", "type", "status", "subject", "date", "location", "private", "users", "estate"] },
      })),
    );
    const out: Appointment[] = [];
    for (const r of res) {
      if (!("data" in r)) continue;
      for (const rec of r.data.records ?? []) {
        const x = (rec.elements ?? {}) as Record<string, unknown>;
        const date = (x.date ?? {}) as { start?: string; end?: string; allDay?: boolean };
        if (!date.start) continue;
        const priv = x.private === true;
        const loc = x.location as { value?: unknown } | null;
        out.push({
          id: String(x.id ?? rec.id),
          start_at: date.start,
          end_at: date.end ?? null,
          all_day: !!date.allDay,
          type_label: str((x.type as { label?: string; value?: string } | null)?.label ?? (x.type as { value?: string } | null)?.value) || null,
          status: str((x.status as { value?: string } | null)?.value) || null,
          subject: priv ? null : str(x.subject) || null,
          location: priv ? null : typeof loc?.value === "string" ? loc.value : null,
          private: priv,
          user_ids: ((x.users ?? []) as { id?: unknown }[]).map((p) => String(p.id)).filter(Boolean),
          estate_id: estateId,
        });
      }
    }
    return [...new Map(out.map((a) => [a.id, a])).values()].sort((a, b) => b.start_at.localeCompare(a.start_at));
  });
}

// ---------- Statistik ----------
export type StatWidget = { id: string; title: string; groupBy: string; target: string; rows: { label: string; value: string }[]; sum?: { label: string; value: string } };

export function estateStats(estateId: string): Promise<StatWidget[]> {
  return cached(`stats:${estateId}`, async () => {
    const d = await onoffice(GET, "estateStatistics", { estateId: Number(estateId), language: "DEU" });
    return (d.records ?? []).map((r) => {
      const e = (r.elements ?? {}) as Record<string, unknown>;
      const rows = (Array.isArray(e.rows) ? e.rows : []) as { label?: unknown; value?: unknown }[];
      return {
        id: String(r.id ?? e.widgetId ?? ""),
        title: str(e.title),
        groupBy: str(e.groupByLabel),
        target: str(e.targetLabel),
        rows: rows.map((x) => ({ label: str(x.label), value: str(x.value) })),
        sum: e.showSumRow ? { label: str(e.sumLabel), value: str(e.sumValue) } : undefined,
      };
    });
  });
}

// ---------- Dateien: ALL files of the property (intern + extern) with publication status ----------
export type OFile = {
  id: string;
  type: string;
  title: string;
  name: string;
  size: number;
  internal: boolean;
  modified: number;
  thumb: string;
  link: string; // for links (virtual tour, film …)
  image: boolean;
  portals: { name: string; on: boolean }[];
};

export function estateAllFiles(estateId: string): Promise<OFile[]> {
  return cached(`files:${estateId}`, async () => {
    const out: OFile[] = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const d = await onoffice(GET, "file", { estateid: Number(estateId), showpublicationstatus: true, includeImageUrl: "medium", listlimit: 100, listoffset: offset }, "estate");
      const recs = d.records ?? [];
      for (const r of recs) {
        const e = (r.elements ?? {}) as Record<string, unknown>;
        const name = str(e.originalname) || str(e.filename) || str(e.name);
        const link = /^https?:\/\//.test(str(e.url)) ? str(e.url) : "";
        const portals: { name: string; on: boolean }[] = [];
        const walk = (x: unknown) => {
          if (Array.isArray(x)) x.forEach(walk);
          else if (x && typeof x === "object") {
            const o = x as Record<string, unknown>;
            const pname = str(o.portalName ?? o.portalname ?? o.name ?? o.portal);
            const st = o.status ?? o.publicationStatus ?? o.published;
            if (pname && st != null) portals.push({ name: pname, on: /^(1|true)$/i.test(String(st)) });
            else Object.values(o).forEach(walk);
          }
        };
        walk(e.publicationstatus);
        out.push({
          id: String(r.id ?? ""),
          type: str(e.type),
          title: str(e.title) || name,
          name,
          size: Number(e.fileSize ?? 0),
          internal: /intern/i.test(str(e.category)),
          modified: Number(e.modified ?? 0),
          thumb: str(e.imageUrl),
          link,
          image: !link && /\.(jpe?g|png|gif|webp|bmp|tiff?)$/i.test(name),
          portals,
        });
      }
      if (recs.length < 100) break;
    }
    return out;
  });
}

// One file's content (base64 from onOffice) – for our download route
export async function estateFileContent(estateId: string, fileId: string): Promise<{ name: string; content: Buffer } | null> {
  const d = await onoffice(GET, "file", { estateid: Number(estateId), fileid: Number(fileId) }, "estate");
  const r = d.records?.[0];
  const e = (r?.elements ?? {}) as Record<string, unknown>;
  const content = str(e.content);
  if (!content) return null;
  return { name: str(e.originalname) || str(e.filename) || `datei-${fileId}`, content: Buffer.from(content, "base64") };
}
