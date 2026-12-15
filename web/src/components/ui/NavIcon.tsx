"use client";
// Icons for the menu (Lucide). The menu list (lib/shell/nav.ts) only stores the name.
import { BookOpen, Bot, Building2, CalendarDays, Columns3, Inbox, LayoutDashboard, LifeBuoy, ListChecks, Mail, Megaphone, Settings, Sparkles, TrendingUp, Users, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  inbox: Inbox,
  tasks: ListChecks,
  calendar: CalendarDays,
  estates: Building2,
  mail: Mail,
  help: LifeBuoy,
  wiki: BookOpen,
  ai: Sparkles,
  board: Columns3,
  admin: Settings,
  team: Users,
  agents: Bot,
  marketing: Megaphone,
  kpi: TrendingUp,
};

export function NavIcon({ name, className = "h-[18px] w-[18px]" }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutDashboard;
  return <Icon className={className} strokeWidth={1.8} aria-hidden />;
}
