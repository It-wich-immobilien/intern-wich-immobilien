"use client";
// Side menu (left). Desktop: always visible. Phone: opens with ☰ in the top bar and closes after a click.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { OPEN_CHAT_EVENT } from "@/components/chat/ChatWidget";
import { GROUPS, matchScore, type NavItem } from "@/lib/shell/nav";
import { NavIcon } from "@/components/ui/NavIcon";
import { Menu } from "lucide-react";

export const TOGGLE_MENU_EVENT = "menu:toggle";

export function Sidebar({
  items,
  labels,
  footer,
}: {
  items: NavItem[];
  labels: Record<string, string>; // menu entries + group headings ("group_knowledge" …)
  footer: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    window.addEventListener(TOGGLE_MENU_EVENT, toggle);
    return () => window.removeEventListener(TOGGLE_MENU_EVENT, toggle);
  }, []);
  // close on navigation (phone)
  useEffect(() => setOpen(false), [pathname]);

  // Active = the entry whose address fits best (e.g. /tickets/WICH-3 → "Aufgaben & Tickets", /tickets → "IT-Hilfe")
  const scored = items.map((i) => ({ key: i.key, score: matchScore(i, pathname) }));
  const best = scored.sort((a, b) => b.score - a.score)[0];
  const isActive = (item: NavItem) => !!best && best.score > 0 && best.key === item.key;
  const base = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors md:py-2";

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside
        className={
          // Desktop: fixed width, never squeezed, never shifted. Phone: slides in from the left.
          "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-neutral-200 bg-white max-md:transition-transform md:sticky md:top-0 md:h-screen " +
          (open ? "" : "max-md:-translate-x-full")
        }
      >
        <Link href="/" className="flex items-center gap-2 px-5 py-4">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-white shadow-sm">W</span>
          <span className="text-sm font-semibold leading-tight">
            Wich Immobilien
            <br />
            <span className="font-normal text-neutral-500">Intern</span>
          </span>
        </Link>
        <nav className="flex-1 overflow-y-auto px-3 py-2">
          {GROUPS.map((group) => {
            const list = items.filter((i) => i.group === group);
            if (!list.length) return null;
            return (
              <div key={group} className="mb-3 space-y-1">
                {group !== "work" && (
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    {labels[`group_${group}`]}
                  </p>
                )}
                {list.map((item) =>
                  item.action === "chat" ? (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        window.dispatchEvent(new Event(OPEN_CHAT_EVENT));
                      }}
                      className={`${base} text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900`}
                    >
                      <NavIcon name={item.icon} />
                      {labels[item.key] ?? item.key}
                    </button>
                  ) : (
                    <Link
                      key={item.key}
                      href={item.href!}
                      aria-current={isActive(item) ? "page" : undefined}
                      className={
                        base +
                        " " +
                        (isActive(item) ? "bg-brand/10 text-brand" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900")
                      }
                    >
                      <NavIcon name={item.icon} />
                      {labels[item.key] ?? item.key}
                    </Link>
                  ),
                )}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-neutral-200 p-3">{footer}</div>
      </aside>
    </>
  );
}

export function MenuButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(TOGGLE_MENU_EVENT))}
      aria-label={label}
      className="rounded-lg p-2 text-neutral-700 hover:bg-neutral-100 md:hidden"
    >
      <Menu className="h-5 w-5" aria-hidden />
    </button>
  );
}
