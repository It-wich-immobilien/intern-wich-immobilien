"use client";
// Hold to confirm (WICH-29, animation 2): instead of "Are you sure?", the button fills while held and sends the
// surrounding form only when full (1.4 s). Letting go early drains it back. Keyboard: hold Space or Enter.
import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";

export function HoldToConfirm({ label, ms = 1400, className = "" }: { label: string; ms?: number; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [p, setP] = useState(0);
  const pr = useRef(0); const dir = useRef(0); const raf = useRef(0); const last = useRef(0); const sent = useRef(false);
  const step = (ts: number) => {
    const dt = last.current ? ts - last.current : 16; last.current = ts;
    pr.current = Math.min(1, Math.max(0, pr.current + (dir.current > 0 ? dt / ms : -dt / 350)));
    setP(pr.current);
    if (pr.current >= 1 && dir.current > 0 && !sent.current) {
      sent.current = true; dir.current = 0;
      ref.current?.form?.requestSubmit();
      return;
    }
    if (pr.current > 0 || dir.current > 0) raf.current = requestAnimationFrame(step);
  };
  const start = () => { if (sent.current) return; dir.current = 1; last.current = 0; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(step); };
  const stop = () => { if (dir.current > 0) { dir.current = -1; last.current = 0; } };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button
      ref={ref}
      type="button"
      className={`mo-hold ${className}`}
      data-full={p >= 1 ? "1" : undefined}
      style={{ ["--p" as string]: p }}
      onPointerDown={(e) => { e.preventDefault(); start(); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start(); } }}
      onKeyUp={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <b aria-hidden />
      <span><Trash2 className="h-4 w-4" aria-hidden /> {label}</span>
    </button>
  );
}
