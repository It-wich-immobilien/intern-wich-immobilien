"use client";
// Submit button that is locked while the form is being sent – one click sends exactly once (no double questions).
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

export function PendingButton({ children, className = "btn btn-primary px-4 py-2.5", name, value, form }: {
  children: ReactNode; className?: string; name?: string; value?: string; form?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} form={form} disabled={pending} aria-busy={pending} className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
