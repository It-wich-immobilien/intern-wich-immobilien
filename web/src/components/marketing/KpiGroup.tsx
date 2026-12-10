// WICH-7.8: the KPI tab in four groups (overview · ad spend · results · the ads). Each group has a small label,
// the question it answers and a thin line on the left, so you can see which sections belong together.
export function KpiGroup({
  id,
  label,
  question,
  children,
}: {
  id: string;
  label: string;
  question: string;
  children: React.ReactNode;
}) {
  return (
    <div id={id} className="space-y-4" role="group" aria-labelledby={`${id}-label`}>
      <div>
        <p id={`${id}-label`} className="text-xs font-semibold uppercase tracking-wider text-brand">
          {label}
        </p>
        <p className="text-sm text-neutral-600">{question}</p>
      </div>
      <div className="space-y-8 border-l-2 border-brand/25 pl-4 md:pl-6">{children}</div>
    </div>
  );
}
