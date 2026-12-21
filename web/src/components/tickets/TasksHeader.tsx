// Header of "Aufgaben & Tickets": title, "Neue Aufgabe" (+ "Neue Idee" for Admins/Geschäftsführung) and the tabs
// Für mich · Von mir vergeben · Zu prüfen · Beteiligt · Ideen · Alle (= all tickets of the company, with filters).
import Link from "next/link";
import { GlideTabs } from "@/components/ui/motion/GlideTabs";
import type { Messages } from "@/i18n/config";
import { Lightbulb, ListChecks, Plus } from "lucide-react";

export type TasksTab = "fuer-mich" | "von-mir" | "pruefen" | "beteiligt" | "ideen" | "alle";

export function TasksHeader({
  tab,
  t,
  extra,
  canIdea = false,
  ideasLabel,
  newIdeaLabel,
}: {
  tab: TasksTab;
  t: Messages["tasks"];
  extra?: React.ReactNode;
  canIdea?: boolean;
  ideasLabel: string;
  newIdeaLabel: string;
}) {
  const tabs: { value: TasksTab; label: string; href: string }[] = [
    { value: "fuer-mich", label: t.tabs.forMe, href: "/aufgaben?ansicht=fuer-mich" },
    { value: "von-mir", label: t.tabs.fromMe, href: "/aufgaben?ansicht=von-mir" },
    { value: "pruefen", label: t.tabs.review, href: "/aufgaben?ansicht=pruefen" },
    { value: "beteiligt", label: t.tabs.involved, href: "/aufgaben?ansicht=beteiligt" },
    { value: "ideen", label: ideasLabel, href: "/aufgaben?ansicht=ideen" },
    { value: "alle", label: t.tabs.all, href: "/tickets/alle" },
  ];
  // WICH-22.3: a fragment, not a wrapper div – the tab row must be a direct child of the page so it can stay
  // below the top bar while the whole page scrolls (sticky only works inside its parent).
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ListChecks className="h-6 w-6 text-brand" aria-hidden /> {t.title}
          </h1>
          <p className="text-sm text-neutral-600">{tab === "alle" ? t.introAll : t.intro}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canIdea && (
            <Link href="/aufgaben/idee" className="btn btn-secondary">
              <Lightbulb className="h-4 w-4 text-amber-500" aria-hidden /> {newIdeaLabel}
            </Link>
          )}
          <Link href="/aufgaben/neu" className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> {t.new}
          </Link>
        </div>
      </div>
      <GlideTabs group="aufgaben" variant="pill" className="tabs-sticky flex flex-wrap items-center gap-2 border-b border-neutral-200 py-2">
        {tabs.map((x) => (
          <Link
            key={x.value}
            href={x.href}
            aria-current={tab === x.value ? "page" : undefined}
            className={
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors " +
              (tab === x.value ? "text-brand" : "text-neutral-600 hover:bg-neutral-100")
            }
          >
            {x.label}
          </Link>
        ))}
        {extra && <span className="ml-auto">{extra}</span>}
      </GlideTabs>
    </>
  );
}
