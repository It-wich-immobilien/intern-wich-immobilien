// Placeholder while a wiki page loads – the page tree on the left stays visible.
export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Wird geladen …</span>
      <div className="h-7 w-2/3 rounded-lg bg-neutral-200" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className={"h-3 rounded bg-neutral-200/70 " + (i % 3 === 2 ? "w-3/4" : "w-full")} />
      ))}
    </div>
  );
}
