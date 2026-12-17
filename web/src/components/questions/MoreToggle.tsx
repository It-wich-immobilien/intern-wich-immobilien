"use client";
// "Mehr Kontext ansehen" / "Weniger Kontext" and "Frühere Fragen ansehen" / "… schließen" (1-05, demo: data-a="mehr", "hin")
import { useState } from "react";

export function MoreToggle({ open: openLabel, close, children }: { open: string; close: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="mehr" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? close : openLabel}
      </button>
      {open && children}
    </>
  );
}
