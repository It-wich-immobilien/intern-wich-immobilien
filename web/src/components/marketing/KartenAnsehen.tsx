"use client";
// "Show all cards" for a carousel ad (0088): loads the cards only on click and shows them in order, with headline and
// text. Used in the KPI ad gallery and on Anton's review cards (Caleb 09.12.2026).
import { useState } from "react";
import { GalleryHorizontal, ImageOff, X } from "lucide-react";

type Karte = { pfad: string | null; titel: string; text: string };

export function KartenAnsehen({ adId, label, close, card, empty }: { adId: string; label: string; close: string; card: string; empty: string }) {
  const [karten, setKarten] = useState<Karte[] | null>(null);
  const [laedt, setLaedt] = useState(false);
  const oeffnen = async () => {
    setLaedt(true);
    try {
      const res = await fetch(`/marketing/anzeigenkarten/${adId}`, { cache: "no-store" });
      setKarten(res.ok ? ((await res.json()) as Karte[]) : []);
    } catch {
      setKarten([]);
    } finally {
      setLaedt(false);
    }
  };
  if (!karten)
    return (
      <button
        type="button"
        onClick={oeffnen}
        disabled={laedt}
        className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-2.5 py-1 text-sm font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"
      >
        <GalleryHorizontal className="h-4 w-4" aria-hidden /> {label}
      </button>
    );
  return (
    <div className="space-y-2">
      {karten.length === 0 ? (
        <p className="text-xs text-neutral-500">{empty}</p>
      ) : (
        <ol className="flex snap-x gap-2 overflow-x-auto pb-1">
          {karten.map((k, i) => (
            <li key={i} className="w-40 shrink-0 snap-start space-y-1">
              {k.pfad ? (
                // eslint-disable-next-line @next/next/no-img-element -- private picture via our own route
                <img src={`/marketing/anzeigenbild/${k.pfad}`} alt={k.titel || `${card} ${i + 1}`} loading="lazy" className="aspect-square w-full rounded-md border border-neutral-200 object-cover dark:border-neutral-800" />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded-md border border-dashed border-neutral-300 text-neutral-400">
                  <ImageOff className="h-5 w-5" aria-hidden />
                </div>
              )}
              <p className="text-xs">
                <b>{card} {i + 1}</b>
                {k.titel && <> · {k.titel}</>}
              </p>
              {k.text && <p className="text-xs text-neutral-500">{k.text}</p>}
            </li>
          ))}
        </ol>
      )}
      <button type="button" onClick={() => setKarten(null)} className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:underline">
        <X className="h-3.5 w-3.5" aria-hidden /> {close}
      </button>
    </div>
  );
}
