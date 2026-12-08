"use client";
// "Video ansehen": loads Meta's own preview player only on click (nothing goes to Facebook before that).
// Used in the KPI ad gallery and on Anton's review cards (Caleb 08.12.2026).
import { useState } from "react";
import { Play, X } from "lucide-react";

export function VideoAbspielen({ adId, label, close, note }: { adId: string; label: string; close: string; note: string }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-2.5 py-1 text-sm font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"
      >
        <Play className="h-4 w-4" aria-hidden /> {label}
      </button>
    );
  return (
    <div className="space-y-1">
      <iframe
        src={`/marketing/anzeigenvideo/${adId}`}
        title={label}
        className="h-[620px] w-full max-w-[360px] rounded-lg border border-neutral-200 bg-white dark:border-neutral-800"
        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
        referrerPolicy="no-referrer"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      />
      <p className="text-xs text-neutral-500">{note}</p>
      <button type="button" onClick={() => setOpen(false)} className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:underline">
        <X className="h-3.5 w-3.5" aria-hidden /> {close}
      </button>
    </div>
  );
}
