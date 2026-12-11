// WICH-24 (Caleb 11.12.2026): the email activities from onOffice, read live – nothing is stored in our database.
// One page of emails (newest first), optionally only one onOffice user and only incoming or outgoing.
// The full text of one email is opened on the property page (Maklerbuch entry, estateLogEntry) – that read is logged
// there. Contains customer data (contact names) → only for signed-in team members, never sent to AI.
import { cached } from "./client";
import { readDropping } from "./estate";
import { readPeople, str, type Person } from "./estateExtra";

export const EMAIL_PAGE_SIZE = 50;
export type EmailDirection = "in" | "out";

export type EmailRow = {
  id: string; // Maklerbuch entry number (Nr)
  date: string; // as onOffice sends it ("2026-12-11 10:15:00", Berlin time)
  direction: EmailDirection | null;
  userId: string; // onOffice user number
  estateIds: number[];
  people: Person[];
};

// onOffice sends numbers as text, lists or "1, 2"
const numbers = (v: unknown): number[] =>
  str(v)
    .split(/[,|\s]+/)
    .filter((x) => /^\d+$/.test(x) && x !== "0")
    .map(Number);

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
        people: numbers(e.Adress_nr)
          .map((a) => people.get(a))
          .filter((p): p is Person => !!p),
      };
    });
    return { rows, total: Number(d.meta?.cntabsolute ?? rows.length) };
  }, 60_000);
}
