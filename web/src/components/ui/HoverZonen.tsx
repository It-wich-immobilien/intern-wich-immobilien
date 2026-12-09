// Invisible hover/tap zones laid over a small chart: one per data point. Hovering (or tapping on a phone, via focus)
// shows the exact number in a small label and a thin guide line. No JavaScript – plain CSS, works in server components.
// Put it inside a `relative` container that holds the chart (Caleb 09.12.2026: charts should show the real numbers).
// fokus=false inside a link (no focusable elements inside <a>): hover only, a tap opens the link
export function HoverZonen({ tips, fokus = true }: { tips: string[]; fokus?: boolean }) {
  return (
    <div className="absolute inset-0 flex">
      {tips.map((tip, i) => (
        <div key={i} tabIndex={fokus ? 0 : undefined} aria-label={fokus ? tip : undefined} className="group relative h-full flex-1 outline-none">
          <span className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px bg-neutral-400 group-hover:block group-focus:block" aria-hidden />
          <span
            role="tooltip"
            className={`pointer-events-none absolute -top-1 z-10 hidden w-max max-w-[12rem] -translate-y-full rounded-md bg-neutral-900 px-2 py-1 text-xs text-white shadow group-hover:block group-focus:block dark:bg-neutral-100 dark:text-neutral-900 ${
              i < tips.length / 2 ? "left-0" : "right-0"
            }`}
          >
            {tip}
          </span>
        </div>
      ))}
    </div>
  );
}
