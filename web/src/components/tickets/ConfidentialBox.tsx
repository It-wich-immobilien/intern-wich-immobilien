import { Lock } from "lucide-react";
// Checkbox "🔒 Vertraulich" in the create forms: then only people involved can see the ticket.
export function ConfidentialBox({ t, defaultChecked = false, disabled = false }: { t: { label: string; hint: string }; defaultChecked?: boolean; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm">
      <input type="checkbox" name="confidential" defaultChecked={defaultChecked} disabled={disabled} className="mt-0.5 h-4 w-4" />
      <span>
        <span className="flex items-center gap-1.5 font-medium">
          <Lock className="h-4 w-4 text-neutral-500" aria-hidden /> {t.label}
        </span>
        <span className="block text-xs text-neutral-500">{t.hint}</span>
      </span>
    </label>
  );
}
