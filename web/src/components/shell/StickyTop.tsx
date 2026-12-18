"use client";
// WICH-22.2: everything at the top of the page (offline bar, "view as" banner, top bar) stays visible while scrolling.
// The height of this block is written to the CSS variable --topbar-h, so tab rows (.tabs-sticky) and other sticky
// parts can sit directly below it – also when the bar wraps onto two lines on a phone or a banner appears.
import { useEffect, useRef } from "react";

export function StickyTop({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--topbar-h", `${el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--topbar-h");
    };
  }, []);
  return (
    <div ref={ref} className="sticky top-0 z-30">
      {children}
    </div>
  );
}
