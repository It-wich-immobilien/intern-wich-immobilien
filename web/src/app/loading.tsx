// Shown immediately when you click a menu item, while the server prepares the page (same frame, sidebar stays).
// Without this file the old page stayed on screen until the new one was completely ready – that felt slow.
// Next.js also loads this placeholder in advance for the links on screen, so the click reacts at once.
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse space-y-5" aria-busy="true" aria-live="polite">
      <span className="sr-only">Wird geladen …</span>
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-lg bg-neutral-200" />
        <div className="h-4 w-80 max-w-full rounded bg-neutral-200/70" />
      </div>
      <div className="flex gap-2">
        <div className="h-8 w-24 rounded-lg bg-neutral-200/70" />
        <div className="h-8 w-24 rounded-lg bg-neutral-200/70" />
        <div className="h-8 w-24 rounded-lg bg-neutral-200/70" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="card space-y-3 p-5">
            <div className="h-4 w-1/2 rounded bg-neutral-200" />
            <div className="h-3 w-full rounded bg-neutral-200/70" />
            <div className="h-3 w-5/6 rounded bg-neutral-200/70" />
            <div className="h-3 w-2/3 rounded bg-neutral-200/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
