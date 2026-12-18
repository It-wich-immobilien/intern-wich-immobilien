"use client";
// Side menu (left). Desktop: always visible. Phone: opens with the menu button in the top bar and closes after a click.
// Tap feedback: the tapped entry is marked at once (colour + small spinner) and the phone menu closes straight away,
// while the next page loads – before, nothing seemed to happen until the new page was ready.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { OPEN_CHAT_EVENT } from "@/components/chat/ChatWidget";
import { GROUPS, matchScore, type NavItem } from "@/lib/shell/nav";
import { NavIcon } from "@/components/ui/NavIcon";
import { BrandLogo } from "./BrandLogo";
import { Bug, Loader2, Menu } from "lucide-react";

export const TOGGLE_MENU_EVENT = "menu:toggle";

export function Sidebar({
  items,
  labels,
  footer,
  counts = {},
}: {
  items: NavItem[];
  counts?: Record<string, number>; // number next to an entry, e.g. "Bei mir" (Niclas 18.12.)
  labels: Record<string, string>; // menu entries + group headings ("group_knowledge" …)
  footer: React.ReactNode;
}) {
  const pathname = usePathname();
  // „Fehler melden“ (BUG, 0045) unten im Menü – nimmt die aktuelle Seite mit, damit niemand sie abtippen muss
  const bugHref = `/tickets?art=fehler&seite=${encodeURIComponent(pathname ?? "")}`;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null); // entry tapped, page still loading

  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    window.addEventListener(TOGGLE_MENU_EVENT, toggle);
    return () => window.removeEventListener(TOGGLE_MENU_EVENT, toggle);
  }, []);
  // close on navigation (phone) and clear the "loading" mark
  useEffect(() => {
    setOpen(false);
    setPending(null);
  }, [pathname]);

  // Active = the entry whose address fits best (e.g. /tickets/WICH-3 → "Aufgaben & Tickets", /tickets → "IT-Hilfe")
  const scored = items.map((i) => ({ key: i.key, score: matchScore(i, pathname) }));
  const best = scored.sort((a, b) => b.score - a.score)[0];
  const isActive = (item: NavItem) =>
    pending ? item.href === pending : !!best && best.score > 0 && best.key === item.key;
  // active:… = short colour change while the finger is on the entry (phones have no hover)
  const base = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors active:bg-brand/15 md:py-2";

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
        <Link href="/" className="block px-5 pb-3 pt-5" aria-label="Wich Immobilien Intern">
          <BrandLogo />
        </Link>
        <nav className="flex-1 overflow-y-auto px-3 py-2">
          {GROUPS.map((group) => {
            const list = items.filter((i) => i.group === group);
            if (!list.length) return null;
            return (
              <div key={group} className="mb-3 space-y-1">
                {group !== "work" && (
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-brand-grey">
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
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab: no mark
                        setOpen(false);
                        if (item.href !== pathname) setPending(item.href!);
                      }}
                      aria-current={isActive(item) ? "page" : undefined}
                      aria-busy={pending === item.href || undefined}
                      className={
                        base +
                        " " +
                        (isActive(item) ? "bg-brand/10 text-brand" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900")
                      }
                    >
                      <NavIcon name={item.icon} />
                      <span className="min-w-0 flex-1 truncate">{labels[item.key] ?? item.key}</span>
                      {pending === item.href ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                      ) : (counts[item.key] ?? 0) > 0 ? (
                        <span className="min-w-5 shrink-0 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold leading-5 text-white">
                          {counts[item.key] > 99 ? "99+" : counts[item.key]}
                        </span>
                      ) : null}
                    </Link>
                  ),
                )}
              </div>
            );
          })}
        </nav>
        {labels.reportBug && (
          <Link
            href={bugHref}
            onClick={() => setOpen(false)}
            className="mx-3 mb-2 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <Bug className="h-3.5 w-3.5" aria-hidden /> {labels.reportBug}
          </Link>
        )}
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
