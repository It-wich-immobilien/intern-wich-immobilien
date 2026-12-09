// /admin/morgen-check – did the automatic jobs run? (Caleb 09.12.2026, migration 0085)
// The list + "notify me in the morning if something is red" (per admin, off by default; the same switch shows the
// morning check card on the own dashboard).
import { Bell, BellOff } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { Alert } from "@/components/ui/Alert";
import { MorgenCheckListe } from "@/components/admin/MorgenCheck";
import { ladeMorgenCheck } from "@/lib/admin/morgenCheck";
import { setMorgenCheckAbo } from "@/lib/admin/morgenCheckActions";

export default async function MorgenCheckPage({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const { ok, fehler } = await searchParams;
  const { t, locale } = await getMessages();
  const tm = t.morgenCheck;
  const m = await ladeMorgenCheck();
  return (
    <div className="space-y-4">
      <section className="space-y-1">
        <h2 className="text-lg font-semibold">{tm.title}</h2>
        <p className="text-sm text-neutral-600">{tm.intro}</p>
      </section>
      {fehler && <Alert kind="error">{t.tickets.errors.generic}</Alert>}
      {ok && <Alert kind="success">{m?.abo ? tm.abo.savedOn : tm.abo.savedOff}</Alert>}
      {!m ? <Alert kind="error">{t.kennzahlen.loadError}</Alert> : <MorgenCheckListe checks={m.checks} t={t} locale={locale} />}
      {m && (
        <form action={setMorgenCheckAbo} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <input type="hidden" name="an" value={m.abo ? "0" : "1"} />
          <p className="text-sm text-neutral-700 dark:text-neutral-300">{m.abo ? tm.abo.hintOn : tm.abo.hintOff}</p>
          <button className="btn btn-secondary">
            {m.abo ? <BellOff className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />} {m.abo ? tm.abo.off : tm.abo.on}
          </button>
        </form>
      )}
    </div>
  );
}
