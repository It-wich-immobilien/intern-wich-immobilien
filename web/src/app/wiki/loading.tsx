// WICH-29: the grey bars shimmer instead of blinking (animation 5).
// Placeholder while a wiki page loads – the page tree on the left stays visible.
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Wird geladen …</span>
      <div className="h-7 w-2/3 rounded-lg mo-skel" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className={"h-3 rounded mo-skel " + (i % 3 === 2 ? "w-3/4" : "w-full")} />
      ))}
    </div>
  );
}
