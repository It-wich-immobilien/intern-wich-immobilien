// WICH-24 (Caleb 11.12.2026): the email activities from onOffice, read live – nothing is stored in our database.
// One page of emails (newest first), optionally only one onOffice user and only incoming or outgoing.
// One email with its full text: emailEntry (asked per property, else per contact – onOffice only sends the text
// together with one of them; seen in the structure check on 11.12.2026). The page logs every look. Contains customer data (contact names) → only for signed-in team members, never sent to AI.
import { cached } from "./client";
import { readDropping } from "./estate";
import { readPeople, str, toText, type Person } from "./estateExtra";

export const EMAIL_PAGE_SIZE = 50;
export type EmailDirection = "in" | "out";

export type EmailRow = {
  id: string; // Maklerbuch entry number (Nr)
  date: string; // as onOffice sends it ("2026-12-11 10:15:00", Berlin time)
  direction: EmailDirection | null;
  userId: string; // onOffice user number
  estateIds: number[];
  addressIds: number[];
  people: Person[];
};

// onOffice sends numbers as text, lists or "1, 2" – sometimes the same contact twice → each number once
const numbers = (v: unknown): number[] => [
  ...new Set(
    str(v)
      .split(/[,|\s]+/)
      .filter((x) => /^\d+$/.test(x) && x !== "0")
      .map(Number),
  ),
];

// what onOffice calls the two directions (seen in the structure check on 11.12.2026: "Eingang" / "Ausgang")
const DIRECTION_VALUE: Record<EmailDirection, string> = { in: "Eingang", out: "Ausgang" };

export function emailPage(opts: { userId: string | null; direction: EmailDirection | null; page: number }): Promise<{ rows: EmailRow[]; total: number }> {
  const { userId, direction, page } = opts;
  return cached(`emails:${userId ?? "all"}:${direction ?? "both"}:${page}`, async () => {
    const filter: Record<string, { op: string; val: unknown }[]> = { Aktionsart: [{ op: "=", val: "Email" }] };
    if (direction) filter.Aktionstyp = [{ op: "=", val: DIRECTION_VALUE[direction] }];
    if (userId) filter.Benutzer_nr = [{ op: "=", val: Number(userId) }];
    const { d } = await readDropping("agentslog", ["Datum", "Aktionstyp", "Benutzer_nr", "Objekt_nr", "Adress_nr"], {
      filter,
      listlimit: EMAIL_PAGE_SIZE,
      listoffset: (page - 1) * EMAIL_PAGE_SIZE,
      sortby: "Datum",
      sortorder: "DESC",
    });
    const raw = (d.records ?? []).map((r) => ({ id: String(r.id ?? ""), e: (r.elements ?? {}) as Record<string, unknown> }));
    const people = await readPeople(raw.flatMap((r) => numbers(r.e.Adress_nr))).catch((err) => {
      console.warn("[onOffice] E-Mail-Kontakte:", err instanceof Error ? err.message : err);
      return new Map<number, Person>();
    });
    const rows = raw.map(({ id, e }): EmailRow => {
      const type = str(e.Aktionstyp);
      return {
        id,
        date: str(e.Datum),
        direction: type === "Eingang" ? "in" : type === "Ausgang" ? "out" : null,
        userId: str(e.Benutzer_nr),
        estateIds: numbers(e.Objekt_nr),
        addressIds: numbers(e.Adress_nr),
        people: numbers(e.Adress_nr)
          .map((a) => people.get(a))
          .filter((p): p is Person => !!p),
      };
    });
    return { rows, total: Number(d.meta?.cntabsolute ?? rows.length) };
  }, 60_000);
}

export type EmailDetail = EmailRow & { note: string; mail: string };

// One email with its text. estate / address come from the list (the link carries them); without either onOffice
// sends no text. Returns null when the entry is not found or is not an email.
export function emailEntry(id: string, estate: number | null, address: number | null): Promise<EmailDetail | null> {
  return cached(`email:${id}:${estate ?? ""}:${address ?? ""}`, async () => {
    const fields = ["Datum", "Aktionsart", "Aktionstyp", "Benutzer_nr", "Objekt_nr", "Adress_nr", "Bemerkung"];
    const bases: Record<string, unknown>[] = [];
    if (estate) bases.push({ estateid: [estate] });
    if (address) bases.push({ addressid: [address] });
    if (!bases.length) bases.push({});
    let found: { id?: string | number; elements?: Record<string, unknown>; [k: string]: unknown } | undefined;
    for (const base of bases) {
      try {
        const { d } = await readDropping("agentslog", fields, { ...base, fullmail: true, filter: { Nr: [{ op: "=", val: Number(id) }] }, listlimit: 5 });
        found = (d.records ?? []).find((r) => String(r.id) === id);
      } catch {
        // filter on Nr not accepted → look through the newest 500 of this property / contact
        const { d } = await readDropping("agentslog", fields, { ...base, fullmail: true, listlimit: 500, sortby: "Datum", sortorder: "DESC" });
        found = (d.records ?? []).find((r) => String(r.id) === id);
      }
      if (found) break;
    }
    if (!found) return null;
    const e = (found.elements ?? {}) as Record<string, unknown>;
    if (str(e.Aktionsart) && str(e.Aktionsart) !== "Email") return null;
    const addressIds = numbers(e.Adress_nr);
    const people = await readPeople(addressIds).catch(() => new Map<number, Person>());
    const type = str(e.Aktionstyp);
    const rawMail = found.mailbody ?? e.mailbody;
    return {
      id,
      date: str(e.Datum),
      direction: type === "Eingang" ? "in" : type === "Ausgang" ? "out" : null,
      userId: str(e.Benutzer_nr),
      estateIds: numbers(e.Objekt_nr),
      addressIds,
      people: addressIds.map((a) => people.get(a)).filter((p): p is Person => !!p),
      note: str(e.Bemerkung),
      mail: rawMail ? toText(str(rawMail)) : "",
    };
  }, 30_000);
}
