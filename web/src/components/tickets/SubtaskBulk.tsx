"use client";
// Unteraufgaben mit Mehrfachauswahl (Bulk-Aktion): Kästchen vor jeder Unteraufgabe, „Alle auswählen“ und eine
// Leiste zum gemeinsamen Ändern von Status, Verantwortlich, Prüfer:in oder Fälligkeit.
// Jede Änderung läuft einzeln durch dieselbe Prüfung wie auf der Ticket-Seite (bulkUpdateTickets → it_update);
// was nicht erlaubt ist, bleibt unverändert und wird mit Grund genannt („2 übersprungen: IT-12.3 braucht eine Lösung“).
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { bulkUpdateTickets } from "@/lib/tickets/actions";
import { STATUSES } from "@/lib/tickets/types";
import type { Messages } from "@/i18n/config";

type Row = { id: string; key: string; content: ReactNode };
type Field = "status" | "assignee" | "reviewer" | "due";

export function SubtaskBulk({
  rows,
  people,
  canEdit,
  t,
  statuses,
}: {
  rows: Row[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  t: Messages["tickets"]["bulk"];
  statuses: Messages["tickets"]["statuses"];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [field, setField] = useState<Field>("status");
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ changed: string[]; skipped: { key: string; error: string }[] } | null>(null);
  const [error, setError] = useState("");

  const all = selected.length === rows.length && rows.length > 0;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const reason = (code: string) => t.reasons[code as keyof typeof t.reasons] ?? t.reasons.generic;

  // „“ bei Prüfer:in = keine Prüfung, bei Fälligkeit = entfernen; bei Status/Verantwortlich ist eine Auswahl nötig
  const ready = field === "reviewer" || field === "due" || value !== "";
  function apply() {
    const change =
      field === "status" ? { status: value } : field === "assignee" ? { assignee: value } : field === "reviewer" ? { reviewer: value || null } : { due: value || null };
    setError("");
    setResult(null);
    start(async () => {
      const r = await bulkUpdateTickets(selected, change);
      if (!r.ok) return setError(reason(r.error));
      setResult({ changed: r.changed, skipped: r.skipped });
      setSelected([]);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      {canEdit && rows.length > 1 && (
        <label className="inline-flex items-center gap-2 text-xs text-neutral-600">
          <input type="checkbox" checked={all} onChange={() => setSelected(all ? [] : rows.map((r) => r.id))} className="h-4 w-4" />
          {t.selectAll}
        </label>
      )}
      <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
        {rows.map((r) => (
          <li key={r.id} className={"flex items-center gap-2 px-3 py-2.5 text-sm " + (selected.includes(r.id) ? "bg-brand/5" : "")}>
            {canEdit && (
              <input
                type="checkbox"
                checked={selected.includes(r.id)}
                onChange={() => toggle(r.id)}
                aria-label={t.selectOne.replace("{key}", r.key)}
                className="h-4 w-4 shrink-0"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">{r.content}</div>
          </li>
        ))}
      </ul>

      {canEdit && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-brand/40 bg-brand/5 p-2 text-sm">
          <span className="font-medium">{t.selected.replace("{n}", String(selected.length))}</span>
          <select
            value={field}
            onChange={(e) => {
              setField(e.target.value as Field);
              setValue("");
            }}
            className="field w-auto py-1 text-sm"
            aria-label={t.what}
          >
            <option value="status">{t.fields.status}</option>
            <option value="assignee">{t.fields.assignee}</option>
            <option value="reviewer">{t.fields.reviewer}</option>
            <option value="due">{t.fields.due}</option>
          </select>
          {field === "status" && (
            <select value={value} onChange={(e) => setValue(e.target.value)} className="field w-auto py-1 text-sm" aria-label={t.fields.status}>
              <option value="">{t.choose}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statuses[s]}
                </option>
              ))}
            </select>
          )}
          {(field === "assignee" || field === "reviewer") && (
            <select value={value} onChange={(e) => setValue(e.target.value)} className="field w-auto py-1 text-sm" aria-label={t.fields[field]}>
              <option value="">{field === "reviewer" ? t.noReviewer : t.choose}</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          {field === "due" && (
            <>
              <input type="date" value={value} onChange={(e) => setValue(e.target.value)} className="field w-auto py-1 text-sm" aria-label={t.fields.due} />
              {!value && <span className="text-xs text-neutral-500">{t.clearDue}</span>}
            </>
          )}
          <button type="button" disabled={pending || !ready} onClick={apply} className="btn btn-primary px-3 py-1 text-sm disabled:opacity-50">
            {pending ? t.applying : t.apply}
          </button>
          <button type="button" onClick={() => setSelected([])} className="text-xs text-neutral-600 hover:underline">
            {t.clear}
          </button>
        </div>
      )}

      {error && <p className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">{error}</p>}
      {result && (
        <div className="rounded-md bg-neutral-50 px-3 py-2 text-xs" role="status">
          {result.changed.length > 0 && <p className="text-green-800">{t.done.replace("{n}", String(result.changed.length))}</p>}
          {result.skipped.length > 0 && (
            <>
              <p className="font-medium text-amber-900">{t.skipped.replace("{n}", String(result.skipped.length))}</p>
              <ul className="ml-4 list-disc text-amber-900">
                {result.skipped.map((s) => (
                  <li key={s.key}>
                    {s.key}: {reason(s.error)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
