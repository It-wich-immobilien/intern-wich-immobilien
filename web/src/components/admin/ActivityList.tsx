// Activity feed: who did what, when – with names (like "last changed by" on pages).
import Link from "next/link";
import type { Messages } from "@/i18n/config";
import { describe, type ActivityRow } from "@/lib/admin/activity";

export function ActivityList({
  rows,
  t,
  roles,
  locale,
}: {
  rows: ActivityRow[];
  t: Messages["admin"];
  roles: Messages["roles"];
  locale: "de" | "en";
}) {
  const roleName = (k: string) => roles[k as keyof typeof roles] ?? k;
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Berlin",
    });
  if (rows.length === 0) return <p className="text-sm text-neutral-500">{t.noActivity}</p>;
  return (
    <ul className="divide-y divide-neutral-100">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-baseline gap-x-2 py-2 text-sm">
          <span className="w-36 shrink-0 text-xs text-neutral-500">{fmt(r.at)}</span>
          {r.actor ? (
            <Link href={`/admin/personen/${r.actor}`} className="font-semibold text-neutral-900 hover:underline">
              {r.actor_name ?? "–"}
            </Link>
          ) : (
            <span className="font-semibold text-neutral-500">{t.system}</span>
          )}
          <span className="text-neutral-700">{describe(r, t.act, roleName)}</span>
          {r.page_path && !r.page_hidden && (
            <Link href={`/wiki/${r.page_path}`} className="text-xs text-neutral-500 underline">
              {t.open}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
