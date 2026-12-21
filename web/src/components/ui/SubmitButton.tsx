"use client";
// Submit button that shows "Bitte warten …" and is disabled while the form is being sent.
// WICH-29: while sending, the button fills up like a progress bar (animation 6).
import { useFormStatus } from "react-dom";

export function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      data-busy={pending ? "1" : undefined}
      className="mo-prog w-full rounded-md bg-neutral-900 px-4 py-2 font-medium text-white transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="mo-fill" aria-hidden />
      {pending ? pendingLabel : label}
    </button>
  );
}
