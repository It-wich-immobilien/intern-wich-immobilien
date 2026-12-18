"use client";
// Hinweis unter Textfeldern – NUR wenn Wich Intern nicht auf Deutsch angezeigt wird (Wunsch Caleb, 02.12.2026):
// Geschrieben wird immer auf Deutsch, die deutsche Fassung ist verbindlich. Wer Deutsch eingestellt hat,
// sieht den Hinweis nie.
// Die Sprache kommt aus dem Cookie (wie auf dem Server) und wird beim Umschalten sofort übernommen –
// der Sprachschalter meldet den Wechsel (Ereignis "wich-locale"), auch ohne neu zu laden.
import { useEffect, useState } from "react";
import { Languages } from "lucide-react";
import { DEFAULT_LOCALE, LOCALE_COOKIE } from "@/i18n/config";

export const LOCALE_EVENT = "wich-locale";

function currentLocale(): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : DEFAULT_LOCALE;
}

export function GermanHint({ className = "" }: { className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const update = () => setShow(currentLocale() !== "de");
    update();
    window.addEventListener(LOCALE_EVENT, update);
    return () => window.removeEventListener(LOCALE_EVENT, update);
  }, []);
  if (!show) return null;
  return (
    <p className={`mt-1 flex items-center gap-1 text-xs text-amber-700 ${className}`}>
      <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden /> Please write in German (Bitte auf Deutsch schreiben) – German is the legally binding language in Wich Intern.
    </p>
  );
}
