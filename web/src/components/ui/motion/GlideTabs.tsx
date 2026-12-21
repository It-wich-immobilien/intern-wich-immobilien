"use client";
// Sliding tab marker (WICH-29, animation 4 "tab pill glide"): the marker under the active tab (or the pill behind it)
// moves to the new tab, front edge first, the back follows. Works with links that set aria-current="page".
// A sticky row (.tabs-sticky) is already positioned, so it stays sticky; anything else gets position:relative.
// The last position is kept per group, so it also glides when the page renders the tabs anew.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const lastBox = new Map<string, { l: number; r: number }>();

export function GlideTabs({ group, variant = "line", className = "", label, children }: {
  group: string; variant?: "line" | "pill"; className?: string; label?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [box, setBox] = useState<{ l: number; r: number; dir: number; anim: boolean } | null>(null);
  useLayoutEffect(() => {
    const nav = ref.current; if (!nav) return;
    const measure = (anim: boolean) => {
      const a = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!a) { setBox(null); return; }
      const n = { l: a.offsetLeft, r: nav.clientWidth - a.offsetLeft - a.offsetWidth };
      const prev = lastBox.get(group);
      lastBox.set(group, n);
      if (anim && prev && (prev.l !== n.l || prev.r !== n.r)) {
        setBox({ ...prev, dir: n.l > prev.l ? 1 : -1, anim: false });
        requestAnimationFrame(() => requestAnimationFrame(() => setBox({ ...n, dir: n.l > prev.l ? 1 : -1, anim: true })));
      } else setBox({ ...n, dir: 0, anim: false });
    };
    measure(true);
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(nav);
    const mo = new MutationObserver(() => measure(true));
    mo.observe(nav, { attributes: true, subtree: true, attributeFilter: ["aria-current"] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [group]);
  const fast = "180ms ease-out", slow = "320ms cubic-bezier(.3,1,.4,1) 60ms";
  const style = box && {
    left: box.l, right: box.r,
    // moving right: the right edge goes first; moving left: the left edge goes first
    transition: !box.anim ? "none" : box.dir > 0 ? `right ${fast}, left ${slow}` : `left ${fast}, right ${slow}`,
  };
  return (
    <nav ref={ref} aria-label={label} className={`${className.includes("tabs-sticky") ? "" : "relative "}${variant === "line" ? "mo-tabs-line" : "mo-tabs-pill"} ${className}`}>
      {box && <span className="mo-glide" style={style ?? undefined} aria-hidden />}
      {children}
    </nav>
  );
}
