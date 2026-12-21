// WICH-29: the grey bars shimmer instead of blinking (animation 5).
// Shown immediately when you click a menu item, while the server prepares the page (same frame, sidebar stays).
// Without this file the old page stayed on screen until the new one was completely ready – that felt slow.
// Next.js also loads this placeholder in advance for the links on screen, so the click reacts at once.
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl space-y-5" aria-busy="true" aria-live="polite">
      <span className="sr-only">Wird geladen …</span>
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-lg mo-skel" />
        <div className="h-4 w-80 max-w-full rounded mo-skel" />
      </div>
      <div className="flex gap-2">
        <div className="h-8 w-24 rounded-lg mo-skel" />
        <div className="h-8 w-24 rounded-lg mo-skel" />
        <div className="h-8 w-24 rounded-lg mo-skel" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="card space-y-3 p-5">
            <div className="h-4 w-1/2 rounded mo-skel" />
            <div className="h-3 w-full rounded mo-skel" />
            <div className="h-3 w-5/6 rounded mo-skel" />
            <div className="h-3 w-2/3 rounded mo-skel" />
          </div>
        ))}
      </div>
    </div>
  );
}
