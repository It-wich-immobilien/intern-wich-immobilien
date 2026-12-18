"use client";
// Write or change the review checklist (WICH-28): by hand, or let Olivia (KI) propose one and then confirm, edit or reject.
import { useState, useTransition } from "react";
import { ClipboardCheck, Plus, Sparkles, X } from "lucide-react";
import { checksDraft, saveChecks, type CheckItem } from "@/lib/tickets/checks";
import { TextActions } from "@/components/ui/TextActions";
import { checksText } from "@/lib/tickets/checkText";

type TextLabels = { copy: string; copied: string; translate: string; translating: string; hide: string; note: string; unavailable: string; failed: string };

type T = {
  edit: string; makerTitle: string; empty: string; olivia: string; oliviaBusy: string; byHand: string; add: string; remove: string;
  save: string; saved: string; doPh: string; wherePh: string; appearsPh: string; proposal: string; reject: string; confidential: string;
  failed: string; off: string; newRound: string; notAllowed: string; generic: string; empty_ticket: string; reviewerOlivia: string; where: string; appears: string; locked: string; cancel: string;
};

const blank: CheckItem = { tun: "", wo: "", erscheint: "" };

export function ChecklistEditor({ ticketId, ticketKey, initial, confidential, oliviaOnly = false, locale, textLabels, t }: {
  ticketId: string; ticketKey: string; initial: CheckItem[]; confidential: boolean; oliviaOnly?: boolean; locale: string; textLabels: TextLabels; t: T;
}) {
  const [items, setItems] = useState<CheckItem[]>(initial);
  const [open, setOpen] = useState(initial.length === 0);
  const [fromOlivia, setFromOlivia] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [thinking, think] = useTransition();
  const [saving, save] = useTransition();
  const changed = JSON.stringify(items) !== JSON.stringify(initial);
  const set = (i: number, patch: Partial<CheckItem>) => setItems((cur) => cur.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setMsg(null); setOpen(true); }} className="btn btn-secondary px-3 py-1.5 text-sm">
          <ClipboardCheck className="h-4 w-4" aria-hidden /> {t.edit}
        </button>
        {msg?.ok && <span className="text-sm text-green-700" role="status">{msg.text}</span>}
      </div>
    );
  }
  return (
    <div className="space-y-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
      <p className="text-sm font-semibold">{t.makerTitle}</p>
      {items.length === 0 && <p className="text-sm text-neutral-600">{oliviaOnly ? t.reviewerOlivia : t.empty}</p>}
      {fromOlivia && <p className="rounded bg-brand/10 px-2 py-1 text-xs text-neutral-800">{t.proposal}</p>}
      {items.map((x, i) => (
        <div key={i} className="grid gap-1.5 rounded-md bg-neutral-50 p-2 dark:bg-neutral-900/40">
          <div className="flex items-start gap-2">
            <span className="mt-2 w-5 shrink-0 text-right font-mono text-xs text-neutral-500">{i + 1}.</span>
            <textarea value={x.tun} rows={2} maxLength={500} onChange={(e) => set(i, { tun: e.target.value })} placeholder={t.doPh} className="field block w-full resize-y py-1.5 text-sm" />
            <button type="button" onClick={() => setItems(items.filter((_, k) => k !== i))} aria-label={t.remove} className="mt-1 rounded p-1 text-neutral-500 hover:bg-neutral-200">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="grid gap-1.5 pl-7 pr-8 sm:grid-cols-2">
            <textarea value={x.wo} rows={2} maxLength={300} onChange={(e) => set(i, { wo: e.target.value })} placeholder={t.wherePh} className="field block w-full resize-y py-1 text-xs" />
            <textarea value={x.erscheint} rows={2} maxLength={500} onChange={(e) => set(i, { erscheint: e.target.value })} placeholder={t.appearsPh} className="field block w-full resize-y py-1 text-xs" />
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {items.length < 10 && !oliviaOnly && (
          <button type="button" onClick={() => setItems([...items, { ...blank }])} className="btn btn-secondary px-3 py-1.5 text-sm">
            <Plus className="h-4 w-4" aria-hidden /> {items.length ? t.add : t.byHand}
          </button>
        )}
        {!confidential && (
          <button
            type="button"
            disabled={thinking || saving}
            onClick={() =>
              think(async () => {
                setMsg(null);
                const r = await checksDraft(ticketId);
                if (r.items) {
                  setItems(r.items);
                  setFromOlivia(true);
                } else setMsg({ ok: false, text: r.error === "empty" ? t.empty_ticket : r.error === "off" ? t.off : r.error === "confidential" ? t.confidential : r.error === "notAllowed" ? t.notAllowed : t.failed });
              })
            }
            className="btn btn-secondary px-3 py-1.5 text-sm"
          >
            <Sparkles className="h-4 w-4" aria-hidden /> {thinking ? t.oliviaBusy : t.olivia}
          </button>
        )}
      </div>
      {confidential && <p className="text-xs text-neutral-500">{t.confidential}</p>}
      {locale === "en" && items.some((x) => x.tun.trim()) && <TextActions text={checksText(items, t.where, t.appears)} target="en" labels={textLabels} />}
      {initial.length > 0 && changed && <p className="text-xs text-neutral-500">{t.newRound}</p>}
      {msg && <p className={`text-sm ${msg.ok ? "text-green-700" : "text-red-700"}`} role="status">{msg.text}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={saving || thinking || !changed}
          onClick={() =>
            save(async () => {
              const r = await saveChecks(ticketId, ticketKey, items);
              setMsg(r.ok ? { ok: true, text: t.saved } : { ok: false, text: r.error === "notAllowed" ? t.notAllowed : r.error === "locked" ? t.locked : t.generic });
              // after saving only the list and "Bearbeiten" (Caleb 16.12.)
              if (r.ok) {
                setFromOlivia(false);
                setOpen(false);
              }
            })
          }
          className="btn btn-primary px-4 py-2 text-sm"
        >
          {t.save}
        </button>
        {/* Abbrechen is always there once a list exists, so "Bearbeiten" can be left without a change (Caleb 18.12.) */}
        {(initial.length > 0 || fromOlivia || changed) && (
          <button
            type="button"
            onClick={() => {
              setItems(initial);
              setFromOlivia(false);
              setMsg(null);
              if (initial.length) setOpen(false);
            }}
            className="btn btn-secondary px-3 py-2 text-sm"
          >
            {fromOlivia ? t.reject : t.cancel}
          </button>
        )}
      </div>
    </div>
  );
}
