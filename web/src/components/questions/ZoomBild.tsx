"use client";
// A picture in "Bei mir": tap it and it opens big over the page; tap again, the X or Escape closes it (Caleb 23.12.).
import { useEffect, useState } from "react";
import { X } from "lucide-react";

export function ZoomBild({ src, alt, close }: { src: string; alt: string; close: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" className="foto-knopf" onClick={() => setOpen(true)} aria-label={alt}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="foto" src={src} alt={alt} />
      </button>
      {open && (
        <div className="foto-gross" role="dialog" aria-modal="true" aria-label={alt} onClick={() => setOpen(false)}>
          <button type="button" className="foto-zu" aria-label={close} onClick={() => setOpen(false)}>
            <X className="h-6 w-6" aria-hidden />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} />
        </div>
      )}
    </>
  );
}
