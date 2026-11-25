// Small line under onOffice lists: "Stand: 11:15 · aus onOffice, alle 15 Minuten aktualisiert"
import { RefreshCw } from "lucide-react";

export function SyncNote({
  state, t, locale,
}: {
  state: { last_ok_at: string | null; last_error: string | null } | null;
  t: { syncedAt: string; neverSynced: string; syncError: string };
  locale: string;
}) {
  const when = state?.last_ok_at
    ? new Date(state.last_ok_at).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" })
    : null;
  return (
    <p className="flex items-center gap-1.5 text-xs text-neutral-400">
      <RefreshCw className="h-3 w-3" aria-hidden />
      {when ? t.syncedAt.replace("{t}", when) : t.neverSynced}
      {state?.last_error && <span className="text-red-700">· {t.syncError}</span>}
    </p>
  );
}
