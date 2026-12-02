"use client";
// Hinweis unter Textfeldern, wenn Wich Intern nicht auf Deutsch angezeigt wird (Wunsch Caleb, 02.12.2026):
// Geschrieben wird immer auf Deutsch – die deutsche Fassung ist verbindlich. Liest die Sprache der Seite
// (<html lang>), damit der Hinweis in jedem Formular ohne weitere Angaben funktioniert.
import { useEffect, useState } from "react";
import { Languages } from "lucide-react";

export function GermanHint({ className = "" }: { className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(document.documentElement.lang !== "de"), []);
  if (!show) return null;
  return (
    <p className={`mt-1 flex items-center gap-1 text-xs text-amber-700 ${className}`}>
      <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden /> Please write in German (Bitte auf Deutsch schreiben) – German is the legally binding language in Wich Intern.
    </p>
  );
}
