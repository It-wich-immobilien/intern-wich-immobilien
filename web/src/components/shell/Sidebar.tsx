"use client";
// Side menu (left). Desktop: always visible. Phone: opens with ☰ in the top bar and closes after a click.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { OPEN_CHAT_EVENT } from "@/components/chat/ChatWidget";
import type { NavItem } from "@/lib/shell/nav";

export const TOGGLE_MENU_EVENT = "menu:toggle";

export function Sidebar({
  items,
  labels,
  footer,
}: {
  items: NavItem[];
  labels: Record<string, string>;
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

  // Active = the menu entry with the longest matching address (so /tickets/alle marks "Alle Tickets", not "Problem melden")
  const matchesPath = (href?: string) =>
    !!href && (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  const best = items.filter((i) => matchesPath(i.href)).sort((a, b) => (b.href?.length ?? 0) - (a.href?.length ?? 0))[0];
  const isActive = (href?: string) => !!href && best?.href === href;
  const base = "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors";

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside
        className={
          // Desktop: fixed width, never squeezed, never shifted. Phone: slides in from the left.
          "fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-neutral-200 bg-white max-md:transition-transform md:sticky md:top-0 md:h-screen " +
          (open ? "" : "max-md:-translate-x-full")
        }
      >
        <Link href="/" className="flex items-center gap-2 px-5 py-4">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-brand text-sm font-bold text-white">W</span>
          <span className="text-sm font-semibold leading-tight">
            Wich Immobilien
            <br />
            <span className="font-normal text-neutral-500">Intern</span>
          </span>
        </Link>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map((item) =>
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
                <span aria-hidden>{item.icon}</span>
                {labels[item.key] ?? item.key}
              </button>
            ) : (
              <Link
                key={item.key}
                href={item.href!}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={
                  base +
                  " " +
                  (isActive(item.href)
                    ? "bg-brand/10 text-brand"
                    : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900")
                }
              >
                <span aria-hidden>{item.icon}</span>
                {labels[item.key] ?? item.key}
              </Link>
            ),
          )}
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
      className="rounded-md p-1.5 text-xl leading-none hover:bg-neutral-100 md:hidden"
    >
      ☰
    </button>
  );
}
