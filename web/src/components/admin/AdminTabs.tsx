"use client";
// Tabs of the admin dashboard (stay below the top bar while scrolling, WICH-22.3)
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GlideTabs } from "@/components/ui/motion/GlideTabs";

export function AdminTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <GlideTabs group="admin" className="tabs-sticky flex flex-wrap gap-1 border-b border-neutral-200 pt-2 text-neutral-900">
      {tabs.map((tab) => {
        const active = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium " +
              (active ? "border-transparent text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-900")
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </GlideTabs>
  );
}
