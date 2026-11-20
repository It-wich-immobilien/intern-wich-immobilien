// Header of "Aufgaben & Tickets": title, "＋ Neue Aufgabe" and the tabs
// Für mich · Von mir vergeben · Zu prüfen · Beteiligt · Alle (= all tickets of the company, with filters).
import Link from "next/link";
import type { Messages } from "@/i18n/config";

export type TasksTab = "fuer-mich" | "von-mir" | "pruefen" | "beteiligt" | "alle";

export function TasksHeader({ tab, t, extra }: { tab: TasksTab; t: Messages["tasks"]; extra?: React.ReactNode }) {
  const tabs: { value: TasksTab; label: string; href: string }[] = [
    { value: "fuer-mich", label: t.tabs.forMe, href: "/aufgaben?ansicht=fuer-mich" },
    { value: "von-mir", label: t.tabs.fromMe, href: "/aufgaben?ansicht=von-mir" },
    { value: "pruefen", label: t.tabs.review, href: "/aufgaben?ansicht=pruefen" },
    { value: "beteiligt", label: t.tabs.involved, href: "/aufgaben?ansicht=beteiligt" },
    { value: "alle", label: t.tabs.all, href: "/tickets/alle" },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">✅ {t.title}</h1>
          <p className="text-sm text-neutral-600">{tab === "alle" ? t.introAll : t.intro}</p>
        </div>
        <Link href="/aufgaben/neu" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">
          ＋ {t.new}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 pb-2">
        {tabs.map((x) => (
          <Link
            key={x.value}
            href={x.href}
            aria-current={tab === x.value ? "page" : undefined}
            className={
              "rounded-md px-3 py-1.5 text-sm font-medium " +
              (tab === x.value ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100")
            }
          >
            {x.label}
          </Link>
        ))}
        {extra && <span className="ml-auto">{extra}</span>}
      </div>
    </div>
  );
}
