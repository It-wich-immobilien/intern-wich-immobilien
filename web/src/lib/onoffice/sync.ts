// Copies the needed onOffice data into our database (read only – nothing is ever written to onOffice).
//  • Mitarbeitende (users)    → onoffice_users
//  • Objekte (all, ~800)      → onoffice_estates   (labels for Objektart/Vermarktungsart/Status from the field config)
//  • Termine yesterday … +30d → onoffice_appointments (private ones without subject)
// Runs at most every 15 minutes (started in the background when someone opens the dashboard, calendar or
// property list), or by hand in Admin. Uses the Supabase secret key – server only.
import { after } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { GET, READ, onoffice, onofficeConfigured } from "./client";

const EVERY_MINUTES = 15;

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_SECRET_KEY missing");
  return createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const str = (v: unknown) => (v == null || v === "" ? null : String(v));
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n !== 0 ? n : null;
};
const day = (d: Date) => d.toISOString().slice(0, 10);

export async function runOnOfficeSync(): Promise<{ ok: boolean; error?: string }> {
  if (!onofficeConfigured()) return { ok: false, error: "not configured" };
  const db = admin();
  const { data: lock } = await db.rpc("onoffice_sync_start");
  if (!lock) return { ok: true }; // another sync is running

  try {
    // 1. Users
    const u = await onoffice(GET, "users");
    const users = (u.records ?? []).map((r) => r.elements ?? {}).map((e) => ({
      id: String(e.id),
      username: str(e.username),
      name: [e.firstname, e.lastname].filter(Boolean).join(" ") || str(e.username),
      active: !/deaktiviert|gesperrt/i.test(String(e.online ?? "")),
      synced_at: new Date().toISOString(),
    }));
    if (users.length) await db.from("onoffice_users").upsert(users);

    // 2. Estates – labels of the select fields from the field configuration
    const f = await onoffice(GET, "fields", { labels: true, language: "DEU", modules: ["estate"] });
    const fields = (f.records?.[0]?.elements ?? {}) as Record<string, { permittedvalues?: Record<string, string> }>;
    const label = (field: string, v: unknown) => {
      const key = str(Array.isArray(v) ? v[0] : v);
      return key ? (fields[field]?.permittedvalues?.[key] ?? key) : null;
    };
    const estates: Record<string, unknown>[] = [];
    for (let offset = 0; offset < 20000; offset += 500) {
      const d = await onoffice(READ, "estate", {
        data: ["Id", "objektnr_extern", "objekttitel", "objektart", "vermarktungsart", "status2", "strasse", "hausnummer", "plz", "ort", "kaufpreis", "kaltmiete", "benutzer", "erstellt_am"],
        listlimit: 500,
        listoffset: offset,
      });
      const recs = d.records ?? [];
      for (const r of recs) {
        const e = r.elements ?? {};
        estates.push({
          id: String(e.Id ?? r.id),
          objektnr: str(e.objektnr_extern),
          title: str(e.objekttitel),
          objektart: label("objektart", e.objektart),
          vermarktungsart: label("vermarktungsart", e.vermarktungsart),
          status: label("status2", e.status2),
          street: str(e.strasse),
          house_no: str(e.hausnummer),
          zip: str(e.plz),
          city: str(e.ort),
          price: num(e.kaufpreis),
          rent: num(e.kaltmiete),
          user_id: str(Array.isArray(e.benutzer) ? e.benutzer[0] : e.benutzer),
          created_on: /^\d{4}-\d{2}-\d{2}/.test(String(e.erstellt_am ?? "")) ? String(e.erstellt_am).slice(0, 10) : null,
          synced_at: new Date().toISOString(),
        });
      }
      if (recs.length < 500) break;
    }
    for (let i = 0; i < estates.length; i += 500) await db.from("onoffice_estates").upsert(estates.slice(i, i + 500));
    if (estates.length) {
      // estates that no longer exist in onOffice
      const ids = new Set(estates.map((e) => e.id as string));
      const { data: existing } = await db.from("onoffice_estates").select("id");
      const gone = ((existing ?? []) as { id: string }[]).map((x) => x.id).filter((id) => !ids.has(id));
      for (let i = 0; i < gone.length; i += 200) await db.from("onoffice_estates").delete().in("id", gone.slice(i, i + 200));
    }

    // 3. Appointments: yesterday … +30 days, in weekly steps (onOffice returns at most 500 per request)
    const from = new Date(Date.now() - 86400000);
    const until = new Date(Date.now() + 30 * 86400000);
    const appts: Record<string, unknown>[] = [];
    for (let s = new Date(from); s < until; s = new Date(s.getTime() + 7 * 86400000)) {
      const e = new Date(Math.min(s.getTime() + 6 * 86400000, until.getTime()));
      const d = await onoffice(GET, "appointmentList", {
        data: ["id", "type", "status", "subject", "date", "location", "private", "users", "estate"],
        filter: { startDate: day(s), endDate: day(e) },
      });
      for (const r of d.records ?? []) {
        const x = r.elements ?? {};
        const date = (x.date ?? {}) as { start?: string; end?: string; allDay?: boolean };
        if (!date.start) continue;
        const priv = x.private === true;
        const loc = x.location as { value?: unknown } | null;
        appts.push({
          id: String(x.id ?? r.id),
          start_at: date.start,
          end_at: date.end ?? null,
          all_day: !!date.allDay,
          type_label: str((x.type as { label?: string; value?: string } | null)?.label ?? (x.type as { value?: string } | null)?.value),
          status: str((x.status as { value?: string } | null)?.value),
          subject: priv ? null : str(x.subject),
          location: priv ? null : typeof loc?.value === "string" ? loc.value : null,
          private: priv,
          user_ids: ((x.users ?? []) as { id?: unknown }[]).map((p) => String(p.id)).filter(Boolean),
          estate_id: str((x.estate as { id?: unknown } | null)?.id),
          synced_at: new Date().toISOString(),
        });
      }
    }
    const unique = [...new Map(appts.map((a) => [a.id as string, a])).values()];
    for (let i = 0; i < unique.length; i += 500) await db.from("onoffice_appointments").upsert(unique.slice(i, i + 500));
    // appointments in the window that were deleted/moved away in onOffice, and old ones (> 7 days)
    const keep = new Set(unique.map((a) => a.id as string));
    const { data: inWindow } = await db
      .from("onoffice_appointments")
      .select("id")
      .gte("start_at", from.toISOString())
      .lte("start_at", until.toISOString());
    const removed = ((inWindow ?? []) as { id: string }[]).map((x) => x.id).filter((id) => !keep.has(id));
    for (let i = 0; i < removed.length; i += 200) await db.from("onoffice_appointments").delete().in("id", removed.slice(i, i + 200));
    await db.from("onoffice_appointments").delete().lt("start_at", new Date(Date.now() - 7 * 86400000).toISOString());

    await db
      .from("onoffice_sync")
      .update({ running_since: null, last_ok_at: new Date().toISOString(), last_error: null, estates: estates.length, appointments: unique.length, users: users.length })
      .eq("id", 1);
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[onOffice-Abgleich]", message);
    await db.from("onoffice_sync").update({ running_since: null, last_error: message.slice(0, 500) }).eq("id", 1);
    return { ok: false, error: message };
  }
}

// Called by pages: if the last successful copy is older than 15 minutes, start one in the background
// (after the page has been sent – nobody waits for onOffice).
export async function syncIfStale(lastOkAt: string | null | undefined) {
  if (!onofficeConfigured()) return;
  if (lastOkAt && Date.now() - new Date(lastOkAt).getTime() < EVERY_MINUTES * 60000) return;
  after(async () => {
    await runOnOfficeSync();
  });
}
