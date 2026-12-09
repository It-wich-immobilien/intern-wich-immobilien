// /admin/akquise – WICH-18 Akquise move: what is already copied from the Akquise app and what is not (yet).
// Part 1 (migration 0084, deploy/akquise_kopie.py every 30 minutes): only tables WITHOUT customer data.
// Shows per table: rows here / rows in the Akquise app, last run, notes; the tables still waiting for part 2;
// and Niclas's targets as they are stored in the Akquise app (table "ziele"). Admins only (layout + database).
import { CircleCheck, CircleAlert, Lock } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/Alert";

type Lauf = { tabelle: string; zeilen: number; quelle: number | null; gelaufen_at: string; fehler: string | null; gespeichert: number };
type Stand = { laeufe: Lauf[]; ziele: Record<string, unknown>[] };

// part 1 = without customer data; part 2 = customer data (people, properties, calls, documents, sales, change log)
const TEIL1 = ["ad_tage", "kampagne_quelle", "werbung_woche", "werbung_hand", "marketing_weeks", "kennzahl_verlauf", "ziele", "bewertungen", "google_bewertungen", "markt_kauffaelle"];
const TEIL2 = [
  "contacts", "properties", "activities", "qualifications", "akquise_termine", "documents", "notes", "lead_herkunft", "sales",
  "beurkundung_objekt", "frist_meldung", "tempo_alarm", "termin_nachfrage", "dubletten_getrennt", "kontakt_vereint", "einwertungen",
  "oo_objekte", "oo_ereignisse", "oo_termine", "oo_kaeufer", "change_log", "users", "cron_status",
];

export default async function AkquiseUmzug() {
  const { t, locale } = await getMessages();
  const tu = t.admin.akquise;
  const loc = locale === "en" ? "en-GB" : "de-DE";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("akquise_kopie_stand");
  const s = (data ?? { laeufe: [], ziele: [] }) as Stand;
  const byName = new Map(s.laeufe.map((l) => [l.tabelle, l]));
  const when = (d: string) => new Date(d).toLocaleString(loc, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });
  const desc = tu.tables as Record<string, string>;

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h2 className="text-lg font-semibold">{tu.heading}</h2>
        <p className="text-sm text-neutral-600">{tu.intro}</p>
      </section>
      {error && <Alert kind="error">{t.kennzahlen.loadError} ({error.message})</Alert>}

      <section className="space-y-2">
        <h3 className="font-semibold">{tu.part1}</h3>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-xs text-neutral-500 dark:border-neutral-800">
                <th className="px-3 py-2 font-medium">{tu.col.table}</th>
                <th className="px-3 py-2 font-medium">{tu.col.content}</th>
                <th className="px-3 py-2 text-right font-medium">{tu.col.rows}</th>
                <th className="px-3 py-2 font-medium">{tu.col.last}</th>
                <th className="px-3 py-2 font-medium">{tu.col.note}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {TEIL1.map((name) => {
                const l = byName.get(name);
                return (
                  <tr key={name}>
                    <td className="px-3 py-2 font-mono text-xs">{name}</td>
                    <td className="px-3 py-2 text-neutral-600">{desc[name] ?? ""}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {l ? `${l.gespeichert.toLocaleString(loc)}${l.quelle != null ? ` / ${l.quelle.toLocaleString(loc)}` : ""}` : "–"}
                    </td>
                    <td className="px-3 py-2 text-neutral-600">{l ? when(l.gelaufen_at) : tu.notYet}</td>
                    <td className="px-3 py-2">
                      {!l ? null : l.fehler ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <CircleAlert className="h-4 w-4" aria-hidden /> {l.fehler}
                        </span>
                      ) : (
                        <CircleCheck className="h-4 w-4 text-green-600" aria-label={tu.ok} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-neutral-500">{tu.rowsHint}</p>
      </section>

      <section className="space-y-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4" aria-hidden /> {tu.part2}
        </h3>
        <p className="text-sm text-neutral-600">{tu.part2Text}</p>
        <p className="flex flex-wrap gap-1.5">
          {TEIL2.map((n) => (
            <span key={n} className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs text-neutral-600 dark:bg-neutral-800">{n}</span>
          ))}
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">{tu.targets}</h3>
        <p className="text-sm text-neutral-600">{tu.targetsText}</p>
        {s.ziele.length === 0 ? (
          <p className="text-sm text-neutral-500">{tu.notYet}</p>
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-xs text-neutral-500 dark:border-neutral-800">
                  <th className="px-3 py-2 font-medium">{tu.col.user}</th>
                  <th className="px-3 py-2 font-medium">{tu.col.figure}</th>
                  <th className="px-3 py-2 text-right font-medium">{tu.col.value}</th>
                  <th className="px-3 py-2 font-medium">{tu.col.changed}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {s.ziele.map((z, n) => (
                  <tr key={n}>
                    <td className="px-3 py-2 font-mono text-xs">{String(z.nutzer_id ?? "–").slice(0, 8)}</td>
                    <td className="px-3 py-2">{String(z.kennzahl ?? "–")}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{String(z.wert ?? "–")}</td>
                    <td className="px-3 py-2 text-neutral-600">{z.geaendert_at ? when(String(z.geaendert_at)) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
