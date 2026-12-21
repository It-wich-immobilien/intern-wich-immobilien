"use client";
// Ten small animations to try out (Caleb 21.12.2026). Pure React + CSS, no library.
// Each card: the demo, what it does, where it could go in Wich Intern. Respects "reduce motion".
import { useEffect, useRef, useState } from "react";
import { Check, Heart, Search, Trash2, ChevronDown, Bell, Pencil, Copy, Archive } from "lucide-react";

type Item = { name: string; what: string; where: string };
type T = { items: Item[]; on: string; off: string; hold: string; deleted: string; save: string; saved: string; reload: string;
  menu: string; edit: string; copy: string; archive: string; searchPh: string; tabs: string[]; skeletonText: string; whereLabel: string };

const CSS = `
.an-card{display:flex;flex-direction:column;gap:12px}
.an-stage{min-height:120px;display:flex;align-items:center;justify-content:center;gap:16px;border-radius:12px;background:var(--an-bg,#f5f5f7);padding:16px;position:relative}
.dark .an-stage{--an-bg:#1f1f22}
/* 1 toggle squash */
.an-sw{width:64px;height:34px;border-radius:999px;background:#d4d4d8;position:relative;transition:background .25s}
.an-sw.on{background:#0071b3}
.an-sw i{position:absolute;top:4px;left:4px;height:26px;width:26px;border-radius:999px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .28s cubic-bezier(.3,1.4,.5,1),width .14s ease-out}
.an-sw.on i{left:34px}
.an-sw.moving i{width:36px}
.an-sw.on.moving i{left:24px}
/* 2 hold */
.an-hold{position:relative;overflow:hidden;border-radius:10px;padding:10px 18px;background:#fee2e2;color:#991b1b;font-weight:600;user-select:none;touch-action:none}
.an-hold b{position:absolute;inset:0;background:#dc2626;transform-origin:left;transform:scaleX(var(--p,0))}
.an-hold span{position:relative;display:inline-flex;align-items:center;gap:8px;mix-blend-mode:normal}
.an-hold.full span{color:#fff}
/* 3 magnetic */
.an-mag{padding:40px;}
.an-mag button{transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.an-mag button span{display:inline-block;transition:transform .25s cubic-bezier(.2,.8,.2,1)}
/* 4 tab pill */
.an-tabs{position:relative;display:flex;gap:4px;background:#e4e4e7;border-radius:999px;padding:4px}
.dark .an-tabs{background:#27272a}
.an-tabs button{position:relative;z-index:1;padding:6px 14px;border-radius:999px;font-size:14px}
.an-tabs .pill{position:absolute;top:4px;bottom:4px;border-radius:999px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.dark .an-tabs .pill{background:#3f3f46}
/* 5 skeleton */
.an-skel{width:100%;max-width:340px;position:relative}
.an-skel .bar{height:12px;border-radius:6px;background:#e4e4e7;margin:8px 0}
.an-skel .shim{background:linear-gradient(90deg,#e4e4e7 0%,#f4f4f5 40%,#e4e4e7 80%);background-size:300% 100%;animation:an-shim 1.2s linear infinite}
@keyframes an-shim{from{background-position:100% 0}to{background-position:-200% 0}}
.an-skel .real{position:absolute;inset:0;-webkit-mask-image:linear-gradient(90deg,#000 40%,transparent 60%);mask-image:linear-gradient(90deg,#000 40%,transparent 60%);-webkit-mask-size:300% 100%;mask-size:300% 100%;-webkit-mask-position:100% 0;mask-position:100% 0}
.an-skel .real.show{animation:an-reveal .9s ease-out forwards}
@keyframes an-reveal{to{-webkit-mask-position:0 0;mask-position:0 0}}
/* 6 progress */
.an-prog{position:relative;height:42px;border-radius:999px;background:#0071b3;color:#fff;font-weight:600;overflow:hidden;transition:width .35s cubic-bezier(.3,1,.4,1),background .3s;width:150px}
.an-prog.run{width:260px;background:#cfe3f1}
.an-prog i{position:absolute;inset:0;background:#0071b3;transform-origin:left;transform:scaleX(var(--p,0))}
.an-prog span{position:relative;display:inline-flex;align-items:center;gap:6px}
.an-prog.done{background:#15803d}
/* 7 origin menu */
.an-menu{position:absolute;z-index:5;min-width:170px;border-radius:12px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:6px;transform:scale(.6);opacity:0;pointer-events:none;transition:transform .22s cubic-bezier(.2,1.2,.4,1),opacity .15s}
.dark .an-menu{background:#27272a}
.an-menu.open{transform:scale(1);opacity:1;pointer-events:auto}
.an-menu button{display:flex;width:100%;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;font-size:14px;text-align:left}
.an-menu button:hover{background:#f4f4f5}
/* 8 search */
.an-search{display:flex;align-items:center;height:42px;border-radius:999px;background:#fff;border:1px solid #d4d4d8;overflow:hidden;transition:width .35s cubic-bezier(.3,1,.4,1);width:42px}
.dark .an-search{background:#18181b}
.an-search.open{width:280px}
.an-search svg{flex:none;margin:0 11px;transition:transform .35s}
.an-search input{border:0;outline:0;background:transparent;width:100%;font-size:14px;opacity:0;transform:translateX(20px);transition:opacity .25s .1s,transform .3s .05s}
.an-search.open input{opacity:1;transform:none}
/* 9 velocity */
.an-vel{width:100%;max-width:340px;position:relative;padding-top:44px}
.an-vel .bub{position:absolute;top:0;transform-origin:50% 100%;padding:4px 10px;border-radius:8px;background:#0071b3;color:#fff;font-weight:600;font-size:14px;white-space:nowrap}
.an-vel input{width:100%}
/* 10 heart */
.an-heart{width:72px;height:72px;cursor:pointer}
.an-heart .wave{animation:an-slosh 1.4s ease-in-out infinite}
.an-heart.solid .wave{animation:none}
@keyframes an-slosh{0%,100%{transform:translateX(0)}50%{transform:translateX(-24px)}}
@media (prefers-reduced-motion:reduce){.an-card *{animation:none!important;transition:none!important}}
`;

function Toggle({ t }: { t: T }) {
  const [on, setOn] = useState(false);
  const [moving, setMoving] = useState(false);
  return (
    <button role="switch" aria-checked={on} aria-label={on ? t.on : t.off}
      className={`an-sw${on ? " on" : ""}${moving ? " moving" : ""}`}
      onClick={() => { setMoving(true); setOn((v) => !v); setTimeout(() => setMoving(false), 160); }}>
      <i />
    </button>
  );
}

function Hold({ t }: { t: T }) {
  const [p, setP] = useState(0);
  const [done, setDone] = useState(false);
  const pr = useRef(0); const dir = useRef(0); const raf = useRef(0); const last = useRef(0);
  const step = (ts: number) => {
    const dt = last.current ? ts - last.current : 16; last.current = ts;
    pr.current = Math.min(1, Math.max(0, pr.current + (dir.current > 0 ? dt / 1400 : -dt / 400)));
    setP(pr.current);
    if (pr.current >= 1 && dir.current > 0) {
      dir.current = 0; setDone(true);
      setTimeout(() => { setDone(false); pr.current = 0; setP(0); }, 1800);
      return;
    }
    if (pr.current > 0 || dir.current > 0) raf.current = requestAnimationFrame(step);
  };
  const start = () => { if (done) return; dir.current = 1; last.current = 0; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(step); };
  const stop = () => { if (dir.current > 0) { dir.current = -1; last.current = 0; } };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button className={`an-hold${p >= 1 ? " full" : ""}`} style={{ ["--p" as string]: p }}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onKeyDown={(e) => e.key === " " && start()} onKeyUp={stop}>
      <b /><span>{done ? <><Check className="h-4 w-4" aria-hidden /> {t.deleted}</> : <><Trash2 className="h-4 w-4" aria-hidden /> {t.hold}</>}</span>
    </button>
  );
}

function Magnet({ t }: { t: T }) {
  const [d, setD] = useState({ x: 0, y: 0 });
  return (
    <div className="an-mag" onPointerMove={(e) => {
      const r = e.currentTarget.getBoundingClientRect();
      setD({ x: (e.clientX - r.left - r.width / 2) / (r.width / 2), y: (e.clientY - r.top - r.height / 2) / (r.height / 2) });
    }} onPointerLeave={() => setD({ x: 0, y: 0 })}>
      <button className="btn btn-primary" style={{ transform: `translate(${d.x * 10}px,${d.y * 8}px)` }}>
        <span style={{ transform: `translate(${d.x * 6}px,${d.y * 4}px)` }}>+ {t.save}</span>
      </button>
    </div>
  );
}

function Tabs({ t }: { t: T }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [i, setI] = useState(0); const prev = useRef(0);
  const [box, setBox] = useState({ l: 4, r: 0 });
  useEffect(() => {
    const el = refs.current[i]; const par = el?.parentElement; if (!el || !par) return;
    setBox({ l: el.offsetLeft, r: par.clientWidth - el.offsetLeft - el.offsetWidth });
  }, [i]);
  const right = i > prev.current;
  return (
    <div className="an-tabs">
      <span className="pill" style={{ left: box.l, right: box.r,
        transition: right ? "right .18s ease-out, left .32s cubic-bezier(.3,1,.4,1) .06s" : "left .18s ease-out, right .32s cubic-bezier(.3,1,.4,1) .06s" }} />
      {t.tabs.map((x, k) => (
        <button key={x} ref={(el) => { refs.current[k] = el; }} onClick={() => { prev.current = i; setI(k); }} aria-pressed={i === k}>{x}</button>
      ))}
    </div>
  );
}

function Skeleton({ t }: { t: T }) {
  const [show, setShow] = useState(false); const [n, setN] = useState(0);
  useEffect(() => { setShow(false); const h = setTimeout(() => setShow(true), 1400); return () => clearTimeout(h); }, [n]);
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="an-skel" key={n}>
        <div className={show ? "" : "shim bar"} style={show ? { visibility: "hidden" } : { width: "70%" }} />
        {!show && <><div className="shim bar" /><div className="shim bar" style={{ width: "50%" }} /></>}
        <div className={`real${show ? " show" : ""}`} style={{ position: show ? "relative" : "absolute" }}>
          <p className="font-semibold">Kennzahlen Dezember</p>
          <p className="text-sm text-neutral-600">{t.skeletonText}</p>
        </div>
      </div>
      <button className="btn btn-secondary" onClick={() => setN((v) => v + 1)}>{t.reload}</button>
    </div>
  );
}

function Progress({ t }: { t: T }) {
  const [p, setP] = useState(0); const [st, setSt] = useState<"idle" | "run" | "done">("idle");
  const go = () => {
    if (st !== "idle") return; setSt("run"); setP(0);
    const t0 = performance.now();
    const tick = (ts: number) => { const v = Math.min(1, (ts - t0) / 1800); setP(v); if (v < 1) requestAnimationFrame(tick); else { setSt("done"); setTimeout(() => { setSt("idle"); setP(0); }, 1300); } };
    setTimeout(() => requestAnimationFrame(tick), 300);
  };
  return (
    <button className={`an-prog${st === "run" ? " run" : ""}${st === "done" ? " done" : ""}`} style={{ ["--p" as string]: p }} onClick={go}>
      {st === "run" && <i />}
      <span>{st === "done" ? <><Check className="h-4 w-4" aria-hidden /> {t.saved}</> : st === "run" ? `${Math.round(p * 100)} %` : t.save}</span>
    </button>
  );
}

function OriginMenu({ t }: { t: T }) {
  const [open, setOpen] = useState<null | "l" | "r">(null);
  const items = [{ i: Pencil, l: t.edit }, { i: Copy, l: t.copy }, { i: Archive, l: t.archive }];
  const menu = (side: "l" | "r") => (
    <div className={`an-menu${open === side ? " open" : ""}`} style={side === "l" ? { top: "calc(50% + 24px)", left: 16, transformOrigin: "top left" } : { bottom: "calc(50% + 24px)", right: 16, transformOrigin: "bottom right" }}>
      {items.map(({ i: I, l }) => <button key={l} onClick={() => setOpen(null)}><I className="h-4 w-4" aria-hidden /> {l}</button>)}
    </div>
  );
  return (
    <>
      <button className="btn btn-secondary absolute left-4" onClick={() => setOpen(open === "l" ? null : "l")}>{t.menu} <ChevronDown className="h-4 w-4" aria-hidden /></button>
      <button className="btn btn-secondary absolute right-4" onClick={() => setOpen(open === "r" ? null : "r")} aria-label={t.menu}><Bell className="h-4 w-4" aria-hidden /></button>
      {menu("l")}{menu("r")}
    </>
  );
}

function SearchExpand({ t }: { t: T }) {
  const [open, setOpen] = useState(false); const inp = useRef<HTMLInputElement>(null);
  return (
    <div className={`an-search${open ? " open" : ""}`} onClick={() => { setOpen(true); setTimeout(() => inp.current?.focus(), 200); }}>
      <Search className="h-5 w-5 text-neutral-500" aria-hidden />
      <input ref={inp} placeholder={t.searchPh} onBlur={(e) => !e.currentTarget.value && setOpen(false)} tabIndex={open ? 0 : -1} />
    </div>
  );
}

function Velocity() {
  const [v, setV] = useState(120); const [tilt, setTilt] = useState(0);
  const last = useRef({ v: 120, t: 0 }); const back = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <div className="an-vel">
      <span className="bub" style={{ left: `calc(${(v / 300) * 100}% - 28px)`, transform: `rotate(${tilt}deg)`, transition: "transform .35s cubic-bezier(.3,1.6,.5,1)" }}>{v} €</span>
      <input type="range" min={0} max={300} value={v} onChange={(e) => {
        const n = Number(e.target.value); const now = performance.now();
        const speed = (n - last.current.v) / Math.max(8, now - last.current.t);
        last.current = { v: n, t: now }; setV(n); setTilt(Math.max(-25, Math.min(25, -speed * 40)));
        if (back.current) clearTimeout(back.current); back.current = setTimeout(() => setTilt(0), 120);
      }} />
    </div>
  );
}

function LiquidHeart() {
  const [lvl, setLvl] = useState(0); const [solid, setSolid] = useState(false);
  const fill = () => {
    if (lvl) { setLvl(0); setSolid(false); return; }
    setLvl(1); setTimeout(() => setSolid(true), 1600);
  };
  const y = 24 - lvl * 22;
  return (
    <svg viewBox="0 0 24 24" className={`an-heart${solid ? " solid" : ""}`} onClick={fill} role="button" aria-pressed={lvl > 0}>
      <defs><clipPath id="an-h"><path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3.2 5 6.6 5c2 0 3.4 1.1 4.2 2.4C11.6 6.1 13 5 15 5c3.4 0 5.4 3.6 4.1 6.8C17.1 16.4 12 21 12 21z" /></clipPath></defs>
      <g clipPath="url(#an-h)">
        <g style={{ transform: `translateY(${y}px)`, transition: "transform 1.4s cubic-bezier(.3,1,.4,1)" }}>
          <path className="wave" d="M-24 1 Q-18 -1 -12 1 T0 1 T12 1 T24 1 T36 1 T48 1 V30 H-24Z" fill="#e11d48" style={{ display: solid ? "none" : undefined }} />
          <rect x="0" y="0" width="24" height="30" fill="#e11d48" style={{ display: solid ? undefined : "none" }} />
        </g>
      </g>
      <Heart x={0} y={0} width={24} height={24} strokeWidth={1.6} color="#e11d48" fill="none" aria-hidden />
    </svg>
  );
}

export function Animationen({ t }: { t: T }) {
  const demos = [<Toggle key={1} t={t} />, <Hold key={2} t={t} />, <Magnet key={3} t={t} />, <Tabs key={4} t={t} />, <Skeleton key={5} t={t} />,
    <Progress key={6} t={t} />, <OriginMenu key={7} t={t} />, <SearchExpand key={8} t={t} />, <Velocity key={9} />, <LiquidHeart key={10} />];
  return (
    <>
      <style>{CSS}</style>
      <div className="grid gap-4 md:grid-cols-2">
        {t.items.map((it, k) => (
          <section key={it.name} className="card an-card p-4">
            <h3 className="font-semibold">{k + 1}. {it.name}</h3>
            <div className="an-stage">{demos[k]}</div>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">{it.what}</p>
            <p className="text-sm"><span className="font-semibold">{t.whereLabel}</span> {it.where}</p>
          </section>
        ))}
      </div>
    </>
  );
}
