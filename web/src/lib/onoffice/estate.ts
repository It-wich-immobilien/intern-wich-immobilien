// One property with ALL its information, read live from onOffice (read only) – for the detail page.
// Not copied into our database: only fetched when someone opens the page.
//
// Layout like in onOffice: every field belongs to a box ("Technische-Angaben", "Preise", "Unterlagen Checkliste" …).
// The box name comes from the onOffice field configuration ("tablename"), so boxes Wich created itself appear too.
// Boxes are sorted into tabs like in onOffice: Grunddaten · Preise/Flächen · Details · Freitexte · Dateien.
// Field names, labels and boxes are kept in memory for 30 minutes.
import { GET, READ, cached, onoffice } from "./client";

type FieldInfo = { label: string; type: string; table: string };
let fieldCache: { at: number; fields: Record<string, FieldInfo> } | null = null;

export async function estateFields(): Promise<Record<string, FieldInfo>> {
  if (fieldCache && Date.now() - fieldCache.at < 30 * 60000) return fieldCache.fields;
  const d = await onoffice(GET, "fields", { labels: true, language: "DEU", modules: ["estate"], realDataTypes: true });
  const raw = (d.records?.[0]?.elements ?? {}) as Record<string, unknown>;
  const fields: Record<string, FieldInfo> = {};
  for (const [name, f] of Object.entries(raw)) {
    // The list also contains entries that are not fields (e.g. the module name "label") → only real field names with a field description
    if (!/^[A-Za-z0-9_\-]+$/.test(name) || !f || typeof f !== "object") continue;
    const info = f as { label?: string; type?: string; tablename?: string };
    if (!info.type) continue;
    fields[name] = { label: info.label || name, type: info.type, table: info.tablename || "" };
  }
  fieldCache = { at: Date.now(), fields };
  return fields;
}

// Fields onOffice refuses when reading (remembered, so we only learn them once)
const refused = new Set<string>();

// Read with a field list; if onOffice refuses a single field ("141: Unknown field: x"), leave it out and try again (max. 10 times)
export async function readDropping(resourcetype: string, data: string[], params: Record<string, unknown>) {
  let names = data.filter((n) => !refused.has(`${resourcetype}.${n}`));
  for (let tries = 0; ; tries++) {
    try {
      return { d: await onoffice(READ, resourcetype, { ...params, data: names }), names };
    } catch (err) {
      const m = err instanceof Error ? /Unknown field:\s*([A-Za-z0-9_\-]+)/.exec(err.message) : null;
      if (!m || tries >= 10) throw err;
      refused.add(`${resourcetype}.${m[1]}`);
      names = names.filter((n) => n !== m[1]);
      console.warn(`[onOffice] Feld übersprungen (${resourcetype}): ${m[1]}`);
    }
  }
}

export type TabKey = "base" | "prices" | "details" | "texts";
export type EstateField = {
  name: string;
  label: string;
  value: string;
  kind: "value" | "bool" | "long";
  on: boolean; // for yes/no fields
  empty: boolean;
};
export type EstateBox = { title: string; tab: TabKey; checklist: boolean; fields: EstateField[] };

// Fallback when onOffice gives no box name: our own groups by field name
const FALLBACK: { title: string; tab: TabKey; test: RegExp }[] = [
  { title: "Preise", tab: "prices", test: /preis|miete|kosten|provision|courtage|kaution|hausgeld|pacht|nebenkosten|rendite|erbpacht|waehrung/i },
  { title: "Flächen", tab: "prices", test: /flaeche|zimmer|anzahl_|grundstueck|nutzfl|wohnfl/i },
  { title: "Geografische-Angaben", tab: "base", test: /^(strasse|hausnummer|plz|ort|land|bundesland|regionaler_zusatz|breitengrad|laengengrad|ortsteil|flurstueck|gemarkung)/i },
  { title: "Zustand", tab: "details", test: /energie|heiz|befeuerung|baujahr|ausweis|warmwasser|primaer|effizienz|co2|zustand|modernis|sanier|erschliess/i },
  { title: "Ausstattung", tab: "details", test: /ausstatt|keller|aufzug|fahrstuhl|stellpl|garage|kueche|bad|boden|kamin|barrierefrei|moebl|dach|balkon|terrasse|sauna|wintergarten|bauweise|etagen/i },
  { title: "Verwaltung", tab: "details", test: /verfuegbar|vermietet|denkmal/i },
];

// Which tab a box belongs to (by its onOffice name)
function tabOf(table: string): TabKey {
  if (/freitext/i.test(table)) return "texts";
  if (/preis|fl(ä|ae)che/i.test(table)) return "prices";
  if (/ausstattung|zustand|infrastruktur|verwaltung|energie/i.test(table)) return "details";
  return "base";
}

const pretty = (table: string) => table.replace(/^obj/i, "").replace(/_/g, " ").trim() || "Weitere Angaben";

// onOffice select values sometimes carry emojis ("❌ Nicht vorhanden", "✔ Aktiviert") – we show plain text
// (status is shown with our own icons). Checked before cleaning nothing is lost: "nicht"/"vorhanden" stay.
export const plain = (v: string) => v.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/\s{2,}/g, " ").trim();

const isEmptyValue = (v: string) =>
  !v.trim() || /^(0|0[.,]0+)(\s*(€|m²|m2|%|EUR))?$/i.test(v.trim()) || /^0000-00-00/.test(v);

export function estateDetails(id: string): Promise<{ boxes: EstateBox[]; raw: Record<string, string> } | null> {
  return cached(`details:${id}`, () => loadDetails(id));
}

async function loadDetails(id: string): Promise<{ boxes: EstateBox[]; raw: Record<string, string> } | null> {
  const fields = await estateFields();
  const { d, names } = await readDropping("estate", Object.keys(fields), {
    filter: { Id: [{ op: "=", val: Number(id) }] },
    listlimit: 1,
    formatoutput: true,
    outputlanguage: "DEU",
  });
  const e = d.records?.[0]?.elements as Record<string, unknown> | undefined;
  if (!e) return null;

  const raw: Record<string, string> = {};
  const boxes = new Map<string, EstateBox>(); // keeps the onOffice order
  for (const name of names) {
    const info = fields[name];
    let v = e[name];
    if (Array.isArray(v)) v = v.filter(Boolean).join(", ");
    if (v != null && typeof v === "object") continue;
    const value = v == null ? "" : plain(String(v));
    raw[name] = value;

    const bool = info.type === "boolean" || /^(ja|nein)$/i.test(value);
    const on = bool && /^(ja|1|true)$/i.test(value.trim());
    const long = !bool && (info.type === "text" || value.length > 160 || value.includes("\n"));
    const empty = bool ? false : isEmptyValue(value);

    let title: string;
    let tab: TabKey;
    if (info.table) {
      title = pretty(info.table);
      tab = long ? "texts" : tabOf(info.table);
    } else {
      const g = FALLBACK.find((x) => x.test.test(name));
      title = long ? "Freitexte" : (g?.title ?? "Weitere Angaben");
      tab = long ? "texts" : (g?.tab ?? "base");
    }
    const key = `${tab}|${title}`;
    if (!boxes.has(key)) boxes.set(key, { title, tab, checklist: false, fields: [] });
    boxes.get(key)!.fields.push({ name, label: info.label, value, kind: bool ? "bool" : long ? "long" : "value", on, empty });
  }

  const list = [...boxes.values()];
  for (const b of list) {
    // A document checklist ("CL …" fields, or a box called "Checkliste") → shown with progress
    const cl = b.fields.filter((f) => /^CL\s/.test(f.label)).length;
    b.checklist = /checkliste/i.test(b.title) || cl >= Math.max(3, b.fields.length / 2);
  }
  return { boxes: list, raw };
}

// A checklist entry counts as "da" when its value says so (Vorhanden, ✅, Ja …) and not "nicht"
export const checklistDone = (f: EstateField) =>
  f.kind === "bool" ? f.on : /vorhanden|erhalten|liegt vor|✅|✔|^ja$/i.test(f.value) && !/nicht|fehlt|❌/i.test(f.value);

// ---------- Photos & documents (onOffice "Dateien" → only the "Extern" ones the API gives out) ----------

export type EstateFile = { url: string; type: string; title: string; image: boolean };

const CATEGORIES = ["Titelbild", "Foto", "Foto_gross", "Grundriss", "Lageplan", "Epass_Skala", "Panorama", "Expose", "Link", "Film-Link", "Ogulo-Link", "Objekt-Link"];

// Published pictures in a good size (header photo + links) – the full file list incl. internal files is estateAllFiles
export function estateFiles(id: string): Promise<EstateFile[]> {
  return cached(`pictures:${id}`, () => loadPictures(id));
}

async function loadPictures(id: string): Promise<EstateFile[]> {
  const d = await onoffice(GET, "estatepictures", { estateids: [Number(id)], categories: CATEGORIES, size: "1600x1200", language: "DEU" });
  const out: EstateFile[] = [];
  const take = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    const f = x as { url?: string; type?: string; title?: string; titel?: string; originalname?: string };
    if (!f.url || !/^https:\/\//.test(f.url)) return;
    const type = f.type ?? "";
    const link = /link/i.test(type);
    const pdf = /\.pdf(\?|$)/i.test(f.url) || /\.pdf$/i.test(f.originalname ?? "") || type === "Expose";
    out.push({ url: f.url, type, title: f.title || f.titel || f.originalname || type, image: !link && !pdf });
  };
  for (const r of d.records ?? []) {
    const el = r.elements as unknown;
    if (Array.isArray(el)) el.forEach(take);
    else if (el && typeof el === "object") {
      take(el);
      for (const v of Object.values(el)) if (Array.isArray(v)) v.forEach(take);
    }
  }
  // Titelbild first, otherwise the onOffice order
  return out.sort((a, b) => Number(b.type === "Titelbild") - Number(a.type === "Titelbild"));
}

// Cover photos for a list of properties (property list): ONE call per 100 properties, small size,
// Titelbild – or the first photo if there is no Titelbild. Kept 15 minutes in memory.
export function coverPictures(ids: string[]): Promise<Map<string, string>> {
  const key = [...ids].sort().join(",");
  return cached(
    `covers:${key}`,
    async () => {
      const out = new Map<string, string>();
      const firstPhoto = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 100) {
        const d = await onoffice(GET, "estatepictures", { estateids: ids.slice(i, i + 100).map(Number), categories: ["Titelbild", "Foto"], size: "240x180" });
        const take = (x: unknown) => {
          if (!x || typeof x !== "object") return;
          const f = x as { estateid?: unknown; url?: unknown; type?: unknown };
          if (typeof f.url !== "string" || !/^https:\/\//.test(f.url) || f.estateid == null) return;
          const id = String(f.estateid);
          if (f.type === "Titelbild" && !out.has(id)) out.set(id, f.url);
          else if (!firstPhoto.has(id)) firstPhoto.set(id, f.url);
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
      for (const [id, url] of firstPhoto) if (!out.has(id)) out.set(id, url);
      return out;
    },
    15 * 60_000,
  );
}
