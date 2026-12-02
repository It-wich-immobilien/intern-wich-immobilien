"use client";
// Weg einer Aufgabe live (WICH-7.4): solange ein KI-Assistent dran ist („KI arbeitet“ / „Prüfung“), baut sich
// die Ticket-Seite alle 5 Sekunden neu auf – neue Fassungen und der nächste Schritt erscheinen von selbst.
// Sobald der Weg weitergeht, verschwindet dieser Baustein (der Server zeigt ihn nur bei KI-Schritten).
// Höchstens 15 Minuten, damit eine vergessene offene Seite nicht endlos nachfragt.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";

export function RouteAutoRefresh({ label }: { label: string }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - started > 15 * 60_000) return window.clearInterval(id);
      if (document.visibilityState === "visible") router.refresh();
    }, 5_000);
    return () => window.clearInterval(id);
  }, [router]);
  return (
    <p className="flex items-center gap-2 text-sm text-violet-800">
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> {label}
    </p>
  );
}
