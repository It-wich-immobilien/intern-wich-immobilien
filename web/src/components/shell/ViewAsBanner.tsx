// Yellow bar while an admin looks at the app "as" another person. Always visible, with "Beenden".
import { endViewAs } from "@/lib/shell/actions";
import { Eye } from "lucide-react";

export function ViewAsBanner({
  name,
  isTest,
  isPlaceholder = false,
  mode,
  t,
}: {
  name: string;
  isTest: boolean;
  isPlaceholder?: boolean;
  mode: "full" | "preview";
  t: { viewingAs: string; test: string; modeFull: string; modePreview: string; end: string; placeholder: string; modePlaceholder: string };
}) {
  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-100 px-4 py-2 text-sm text-amber-900 md:px-6">
      <p className="flex flex-wrap items-center gap-x-1">
        <Eye className="mr-1 h-4 w-4 shrink-0" aria-hidden /> {t.viewingAs} <b>{name}</b>
        {isTest && <span className="ml-2 rounded bg-amber-300/60 px-1.5 py-0.5 text-xs">{t.test}</span>}
        {isPlaceholder && <span className="ml-2 rounded bg-amber-300/60 px-1.5 py-0.5 text-xs">{t.placeholder}</span>}
        <span className="ml-2 text-xs">· {isPlaceholder ? t.modePlaceholder : mode === "full" ? t.modeFull : t.modePreview}</span>
      </p>
      <form action={endViewAs}>
        <button type="submit" className="rounded-md border border-amber-800/40 px-3 py-1 text-xs font-medium hover:bg-amber-300/40">
          {t.end}
        </button>
      </form>
    </div>
  );
}
