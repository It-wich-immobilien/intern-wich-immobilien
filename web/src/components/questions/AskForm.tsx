"use client";
// Form "Frage stellen / Info schicken" on the ticket page (WICH-26.1). An info has no suggestion and no answers to tap.
import { useState } from "react";
import { Send } from "lucide-react";
import { askQuestion } from "@/lib/questions/actions";
import { GermanHint } from "@/components/ui/GermanHint";
import { PendingButton } from "./PendingButton";

type T = {
  to: string; kindLabel: string; kindQuestion: string; kindInfo: string; titleLabel: string; titlePh: string; infoTitleLabel: string;
  shortLabel: string; suggestionLabel: string; choicesLabel: string; moreLabel: string; submit: string; submitInfo: string; hint: string; hintInfo: string;
};

export function AskForm({ ticketId, ticketKey, back, people, t }: { ticketId: string; ticketKey: string; back: string; people: { id: string; name: string }[]; t: T }) {
  const [kind, setKind] = useState<"frage" | "info">("frage");
  const info = kind === "info";
  return (
    <form action={askQuestion} className="mt-3 space-y-3">
      <input type="hidden" name="ticket" value={ticketId} />
      <input type="hidden" name="key" value={ticketKey} />
      <input type="hidden" name="back" value={back} />
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">{t.kindLabel}</legend>
        {(["frage", "info"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            {k === "frage" ? t.kindQuestion : t.kindInfo}
          </label>
        ))}
      </fieldset>
      <label className="block text-sm font-medium">
        {t.to}
        <select name="to" required className="field mt-1 block w-full" defaultValue={people.length === 1 ? people[0].id : ""}>
          {people.length > 1 && <option value="">–</option>}
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        {info ? t.infoTitleLabel : t.titleLabel}
        <input name="title" required maxLength={200} placeholder={info ? undefined : t.titlePh} className="field mt-1 block w-full" />
      </label>
      <label className="block text-sm font-medium">
        {t.shortLabel}
        <input name="short" maxLength={2000} className="field mt-1 block w-full" />
      </label>
      {!info && (
        <>
          <label className="block text-sm font-medium">
            {t.suggestionLabel}
            <textarea name="suggestion" rows={2} maxLength={1000} className="field mt-1 block w-full" />
          </label>
          <fieldset>
            <legend className="text-sm font-medium">{t.choicesLabel}</legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <input key={i} name={`choice${i}`} maxLength={80} className="field block w-full" aria-label={`${t.choicesLabel} ${i}`} />
              ))}
            </div>
          </fieldset>
        </>
      )}
      <label className="block text-sm font-medium">
        {t.moreLabel}
        <textarea name="more" rows={3} maxLength={10000} className="field mt-1 block w-full" />
      </label>
      <GermanHint />
      <p className="text-xs text-neutral-500">{info ? t.hintInfo : t.hint}</p>
      <PendingButton className="btn btn-primary px-5 py-2.5">
        <Send className="h-5 w-5" aria-hidden /> {info ? t.submitInfo : t.submit}
      </PendingButton>
    </form>
  );
}
