"use client";
// Icons for the menu (Lucide). The menu list (lib/shell/nav.ts) only stores the name.
import { BookOpen, Columns3, LayoutDashboard, LifeBuoy, ListChecks, Settings, Sparkles, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  tasks: ListChecks,
  help: LifeBuoy,
  wiki: BookOpen,
  ai: Sparkles,
  board: Columns3,
  admin: Settings,
};

export function NavIcon({ name, className = "h-[18px] w-[18px]" }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutDashboard;
  return <Icon className={className} strokeWidth={1.8} aria-hidden />;
}
