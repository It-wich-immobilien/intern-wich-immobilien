"use client";
// Screen 1-10: after an answer a short bar "Ja gesendet." with "Rückgängig" (WICH-26.1).
// Shown for 12 seconds; the database allows the undo for 2 minutes (0104), so a slow click still works.
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { undoAnswer } from "@/lib/questions/actions";

function UndoButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending}>
      {label}
    </button>
  );
}

export function UndoBar({ id, kind, back, text, undo, at }: { id: string; kind?: string; back: string; text: string; undo: string; at: number }) {
  // a reload long after the answer shows nothing
  const [show, setShow] = useState(() => !at || Date.now() - at < 12_000);
  useEffect(() => {
    if (!show) return;
    const left = at ? Math.max(1000, 12_000 - (Date.now() - at)) : 12_000;
    const timer = setTimeout(() => setShow(false), left);
    return () => clearTimeout(timer);
  }, [show, at]);
  if (!show) return null;
  return (
    <form action={undoAnswer} className="meld" role="status">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {kind && <input type="hidden" name="kind" value={kind} />}
      <span>{text}</span>
      <UndoButton label={undo} />
    </form>
  );
}
