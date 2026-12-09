"use client";
// "Video ansehen": plays the real video file (route …/datei, since 09.12.2026 with the page permissions) in our own
// player. If Meta does not hand out the file, it falls back to Meta's own preview player (route …/<adId>).
// Nothing is loaded before the click. Used in the KPI ad gallery and on Anton's review cards.
import { useState } from "react";
import { Play, X } from "lucide-react";

export function VideoAbspielen({ adId, label, close, note, noteFallback }: { adId: string; label: string; close: string; note: string; noteFallback?: string }) {
  const [open, setOpen] = useState(false);
  const [fallback, setFallback] = useState(false);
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
      {!fallback ? (
        <video
          src={`/marketing/anzeigenvideo/${adId}/datei`}
          controls
          autoPlay
          playsInline
          preload="metadata"
          onError={() => setFallback(true)}
          className="w-full max-w-[360px] rounded-lg border border-neutral-200 bg-black dark:border-neutral-800"
        />
      ) : (
        <iframe
          src={`/marketing/anzeigenvideo/${adId}`}
          title={label}
          className="h-[620px] w-full max-w-[360px] rounded-lg border border-neutral-200 bg-white dark:border-neutral-800"
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
          referrerPolicy="no-referrer"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        />
      )}
      <p className="text-xs text-neutral-500">{fallback ? (noteFallback ?? note) : note}</p>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setFallback(false);
        }}
        className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:underline"
      >
        <X className="h-3.5 w-3.5" aria-hidden /> {close}
      </button>
    </div>
  );
}
